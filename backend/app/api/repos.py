import os
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks, status
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app.api.deps import get_current_user
from app.models.models import User, Repository
from app.schemas.schemas import RepositoryCreate, RepositoryResponse
from app.services.git_service import GitService
from app.services.parser_service import ParserService
from app.services.qdrant_service import QdrantService
from app.config import settings
from loguru import logger

router = APIRouter()

def index_repository_task(repo_id: int, db_session_maker):
    """
    Background worker task to clone a repository, parse AST symbols,
    and upsert embeddings to local Qdrant.
    """
    db = db_session_maker()
    repo = db.query(Repository).filter(Repository.id == repo_id).first()
    if not repo:
        logger.error(f"Repository {repo_id} not found in database for background indexing.")
        db.close()
        return

    try:
        # Step 1: Update status to cloning
        logger.info(f"Starting background clone for repository '{repo.name}'...")
        repo.status = "cloning"
        db.commit()

        # Step 2: Clone repository
        dest_path = os.path.abspath(os.path.join(settings.REPO_STORAGE_PATH, f"{repo.id}_{repo.name}"))
        latest_commit = GitService.clone_repository(
            clone_url=repo.clone_url,
            dest_path=dest_path,
            branch=repo.branch
        )
        
        repo.local_path = dest_path
        repo.latest_commit = latest_commit
        repo.status = "indexing"
        db.commit()

        # Step 3: Parse and Vectorize files
        logger.info(f"Cloned successfully. Parsing and indexing codebase at: {dest_path}...")
        files = GitService.list_files_flat(dest_path)
        logger.info(f"Found {len(files)} files to index.")
        
        for file_meta in files:
            file_path = file_meta["path"]
            try:
                content = GitService.read_file_content(dest_path, file_path)
                symbols = ParserService.parse_code_to_symbols(content, file_path)
                QdrantService.index_repository_symbols(
                    repository_id=repo.id,
                    symbols=symbols,
                    file_path=file_path
                )
            except Exception as fe:
                logger.error(f"Error indexing file {file_path}: {fe}")
                continue

        # Step 4: Complete
        repo.status = "ready"
        db.commit()
        logger.info(f"Repository '{repo.name}' (ID: {repo.id}) is now READY.")

    except Exception as e:
        logger.exception(f"Background indexing task failed for repository {repo.id}: {e}")
        repo.status = "failed"
        db.commit()
    finally:
        db.close()

@router.post("/clone", response_model=RepositoryResponse, status_code=status.HTTP_202_ACCEPTED)
def clone_and_index_repo(
    repo_in: RepositoryCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Kicks off repository cloning and semantic indexing as a background task.
    """
    if not repo_in.clone_url:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Clone URL is required."
        )

    # Simple name extraction from Github URL
    repo_name = repo_in.name
    if not repo_name:
        repo_name = repo_in.clone_url.rstrip("/").split("/")[-1]
        if repo_name.endswith(".git"):
            repo_name = repo_name[:-4]

    # Create DB entry
    db_repo = Repository(
        name=repo_name,
        clone_url=repo_in.clone_url,
        branch=repo_in.branch or "main",
        local_path="",  # Will be set after cloning
        status="pending",
        owner_id=current_user.id
    )
    db.add(db_repo)
    db.commit()
    db.refresh(db_repo)

    # Launch background indexing
    from app.database import SessionLocal
    background_tasks.add_task(
        index_repository_task,
        db_repo.id,
        SessionLocal
    )

    return db_repo

@router.get("", response_model=List[RepositoryResponse])
def get_user_repositories(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Lists all repositories owned by the current user.
    """
    return db.query(Repository).filter(Repository.owner_id == current_user.id).all()

@router.get("/{repo_id}", response_model=RepositoryResponse)
def get_repository_details(
    repo_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Gets details of a specific repository.
    """
    repo = db.query(Repository).filter(
        Repository.id == repo_id,
        Repository.owner_id == current_user.id
    ).first()
    if not repo:
        raise HTTPException(status_code=404, detail="Repository not found.")
    return repo

@router.delete("/{repo_id}", status_code=status.HTTP_200_OK)
def delete_repository(
    repo_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Deletes the repository record, local cloned directory, and Qdrant index.
    """
    repo = db.query(Repository).filter(
        Repository.id == repo_id,
        Repository.owner_id == current_user.id
    ).first()
    if not repo:
        raise HTTPException(status_code=404, detail="Repository not found.")

    # 1. Delete Qdrant indexes
    QdrantService.delete_repository_data(repo_id)

    # 2. Delete local directory
    if repo.local_path and os.path.exists(repo.local_path):
        try:
            shutil = __import__("shutil")
            shutil.rmtree(repo.local_path)
        except Exception as e:
            logger.error(f"Failed to remove repository directory {repo.local_path}: {e}")

    # 3. Delete DB record
    db.delete(repo)
    db.commit()
    return {"detail": "Repository deleted successfully."}

@router.get("/{repo_id}/tree")
def get_repo_tree(
    repo_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Returns the nested folder and file structure of the repository.
    """
    repo = db.query(Repository).filter(
        Repository.id == repo_id,
        Repository.owner_id == current_user.id
    ).first()
    if not repo:
        raise HTTPException(status_code=404, detail="Repository not found.")

    if repo.status != "ready" and repo.status != "indexing":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Repository is not indexed yet. Current status: {repo.status}"
        )

    if not os.path.exists(repo.local_path):
        raise HTTPException(status_code=404, detail="Cloned repository path not found.")

    return GitService.get_repo_structure_tree(repo.local_path)

@router.get("/{repo_id}/file")
def get_file_content(
    repo_id: int,
    file_path: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Reads the content of a specific code file in the repository.
    """
    repo = db.query(Repository).filter(
        Repository.id == repo_id,
        Repository.owner_id == current_user.id
    ).first()
    if not repo:
        raise HTTPException(status_code=404, detail="Repository not found.")

    if not os.path.exists(repo.local_path):
        raise HTTPException(status_code=404, detail="Cloned repository folder not found.")

    try:
        content = GitService.read_file_content(repo.local_path, file_path)
        return {"content": content, "file_path": file_path}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
