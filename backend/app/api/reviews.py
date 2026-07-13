from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app.api.deps import get_current_user
from app.models.models import User, Repository, ReviewReport
from app.schemas.schemas import ReviewReportResponse
from app.services.git_service import GitService
from app.services.llm_service import LLMService
from loguru import logger

router = APIRouter()

@router.post("/analyze", response_model=ReviewReportResponse)
def analyze_file(
    repository_id: int,
    file_path: str,
    force_refresh: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Analyzes a file using Llama 3.2 and generates a static code review report.
    Caches results unless force_refresh=True.
    """
    # 1. Verify repository permissions
    repo = db.query(Repository).filter(
        Repository.id == repository_id,
        Repository.owner_id == current_user.id
    ).first()
    
    if not repo:
        raise HTTPException(
            status_code=404, 
            detail="Repository not found or access denied."
        )

    # 2. Check if a report already exists
    if not force_refresh:
        existing_report = db.query(ReviewReport).filter(
            ReviewReport.repository_id == repository_id,
            ReviewReport.file_path == file_path
        ).order_by(ReviewReport.created_at.desc()).first()
        
        if existing_report:
            return existing_report

    # 3. Read file content
    try:
        content = GitService.read_file_content(repo.local_path, file_path)
    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"Could not read file {file_path}: {str(e)}"
        )

    # 4. Generate code review via LLM
    logger.info(f"Generating code review report for {file_path} in repo {repo.name}...")
    report_content = LLMService.review_code(content, file_path)

    # 5. Save report to database
    db_report = ReviewReport(
        repository_id=repository_id,
        file_path=file_path,
        report_content=report_content
    )
    db.add(db_report)
    db.commit()
    db.refresh(db_report)
    
    return db_report

@router.get("/repo/{repo_id}", response_model=List[ReviewReportResponse])
def get_repo_reports(
    repo_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Retrieves all code review reports generated for a specific repository.
    """
    # Verify repository ownership
    repo = db.query(Repository).filter(
        Repository.id == repo_id,
        Repository.owner_id == current_user.id
    ).first()
    
    if not repo:
        raise HTTPException(status_code=404, detail="Repository not found.")

    return db.query(ReviewReport).filter(
        ReviewReport.repository_id == repo_id
    ).order_by(ReviewReport.created_at.desc()).all()
