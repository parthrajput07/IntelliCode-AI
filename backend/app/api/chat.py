import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app.api.deps import get_current_user
from app.models.models import User, Repository, ChatSession, ChatMessage
from app.schemas.schemas import ChatSessionCreate, ChatSessionResponse, MessageCreate, MessageResponse
from app.services.llm_service import LLMService
from loguru import logger

router = APIRouter()

@router.post("/sessions", response_model=ChatSessionResponse, status_code=status.HTTP_201_CREATED)
def create_chat_session(
    session_in: ChatSessionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Creates a new chat session for a specific repository.
    """
    # Verify repository exists and belongs to the user
    repo = db.query(Repository).filter(
        Repository.id == session_in.repository_id,
        Repository.owner_id == current_user.id
    ).first()
    
    if not repo:
        raise HTTPException(
            status_code=404, 
            detail="Repository not found or access denied."
        )

    session_id = str(uuid.uuid4())
    db_session = ChatSession(
        id=session_id,
        user_id=current_user.id,
        repository_id=repo.id
    )
    db.add(db_session)
    db.commit()
    db.refresh(db_session)
    return db_session

@router.get("/sessions", response_model=List[ChatSessionResponse])
def get_chat_sessions(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Gets all active chat sessions for the current user.
    """
    return db.query(ChatSession).filter(ChatSession.user_id == current_user.id).all()

@router.get("/sessions/{session_id}", response_model=ChatSessionResponse)
def get_chat_session_details(
    session_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Gets details (including message history) of a specific chat session.
    """
    session = db.query(ChatSession).filter(
        ChatSession.id == session_id,
        ChatSession.user_id == current_user.id
    ).first()
    
    if not session:
        raise HTTPException(status_code=404, detail="Chat session not found.")
    return session

@router.post("/sessions/{session_id}/message", response_model=MessageResponse)
def send_chat_message(
    session_id: str,
    msg_in: MessageCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Sends a message to the AI, runs the codebase search RAG pipeline, 
    and saves both the user request and AI response.
    """
    # 1. Verify session exists and belongs to user
    session = db.query(ChatSession).filter(
        ChatSession.id == session_id,
        ChatSession.user_id == current_user.id
    ).first()
    
    if not session:
        raise HTTPException(status_code=404, detail="Chat session not found.")

    # 2. Save user message
    user_msg = ChatMessage(
        session_id=session_id,
        sender="user",
        content=msg_in.content
    )
    db.add(user_msg)
    db.commit()

    # 3. Pull previous messages for LLM context (limited to last 10 messages for speed/token budget)
    past_messages_db = db.query(ChatMessage).filter(
        ChatMessage.session_id == session_id
    ).order_by(ChatMessage.timestamp.asc()).all()
    
    # Map to LLM service input format
    history = [
        {"sender": m.sender, "content": m.content} 
        for m in past_messages_db[:-1]  # Exclude the user message we just added (we pass it as query)
    ]

    # 4. Generate AI response using RAG
    repo_name = session.repository.name
    repo_id = session.repository.id
    
    ai_response_text = LLMService.chat_with_repo(
        repository_id=repo_id,
        query=msg_in.content,
        history=history,
        repo_name=repo_name
    )

    # 5. Save AI message
    ai_msg = ChatMessage(
        session_id=session_id,
        sender="ai",
        content=ai_response_text
    )
    db.add(ai_msg)
    db.commit()
    db.refresh(ai_msg)

    return ai_msg

@router.delete("/sessions/{session_id}", status_code=status.HTTP_200_OK)
def delete_chat_session(
    session_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Deletes a chat session and all its messages.
    """
    session = db.query(ChatSession).filter(
        ChatSession.id == session_id,
        ChatSession.user_id == current_user.id
    ).first()
    
    if not session:
        raise HTTPException(status_code=404, detail="Chat session not found.")

    db.delete(session)
    db.commit()
    return {"detail": "Chat session deleted successfully."}
