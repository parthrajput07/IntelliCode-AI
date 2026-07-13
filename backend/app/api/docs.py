from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app.api.deps import get_current_user
from app.models.models import User, Repository, Documentation
from app.schemas.schemas import DocumentationResponse
from app.services.git_service import GitService
from app.services.llm_service import LLMService
from loguru import logger

router = APIRouter()

@router.post("/explain", response_model=DocumentationResponse)
def explain_file(
    repository_id: int,
    file_path: str,
    force_refresh: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Generates detailed explanation/documentation for a file using Llama 3.2.
    Caches results unless force_refresh=True.
    """
    # 1. Verify repository ownership
    repo = db.query(Repository).filter(
        Repository.id == repository_id,
        Repository.owner_id == current_user.id
    ).first()
    
    if not repo:
        raise HTTPException(
            status_code=404, 
            detail="Repository not found or access denied."
        )

    # 2. Check if documentation already exists
    if not force_refresh:
        existing_doc = db.query(Documentation).filter(
            Documentation.repository_id == repository_id,
            Documentation.file_path == file_path
        ).order_by(Documentation.created_at.desc()).first()
        
        if existing_doc:
            return existing_doc

    # 3. Read file content
    try:
        content = GitService.read_file_content(repo.local_path, file_path)
    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"Could not read file {file_path}: {str(e)}"
        )

    # 4. Generate explanation via LLM
    logger.info(f"Generating file explanation for {file_path} in repo {repo.name}...")
    doc_content = LLMService.explain_code(content, file_path)

    # 5. Save explanation to database
    db_doc = Documentation(
        repository_id=repository_id,
        file_path=file_path,
        doc_content=doc_content
    )
    db.add(db_doc)
    db.commit()
    db.refresh(db_doc)
    
    return db_doc

@router.get("/repo/{repo_id}", response_model=List[DocumentationResponse])
def get_repo_documentations(
    repo_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Retrieves all generated explanations/docs for a specific repository.
    """
    # Verify repository ownership
    repo = db.query(Repository).filter(
        Repository.id == repo_id,
        Repository.owner_id == current_user.id
    ).first()
    
    if not repo:
        raise HTTPException(status_code=404, detail="Repository not found.")

    return db.query(Documentation).filter(
        Documentation.repository_id == repo_id
    ).order_by(Documentation.created_at.desc()).all()
