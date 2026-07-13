from pydantic import BaseModel, EmailStr, Field
from typing import Optional, List
from datetime import datetime

# --- Token & Auth Schemas ---
class Token(BaseModel):
    access_token: str
    token_type: str

class TokenData(BaseModel):
    email: Optional[str] = None
    user_id: Optional[int] = None

# --- User Schemas ---
class UserBase(BaseModel):
    email: EmailStr
    full_name: Optional[str] = None

class UserCreate(UserBase):
    password: str

class UserResponse(UserBase):
    id: int
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True

# --- Repository Schemas ---
class RepositoryBase(BaseModel):
    name: str
    clone_url: Optional[str] = None
    branch: Optional[str] = "main"

class RepositoryCreate(RepositoryBase):
    pass

class RepositoryResponse(RepositoryBase):
    id: int
    local_path: str
    status: str
    latest_commit: Optional[str] = None
    created_at: datetime
    owner_id: int

    class Config:
        from_attributes = True

# --- Chat Schemas ---
class MessageBase(BaseModel):
    content: str

class MessageCreate(MessageBase):
    pass

class MessageResponse(MessageBase):
    id: int
    session_id: str
    sender: str  # "user" or "ai"
    timestamp: datetime

    class Config:
        from_attributes = True

class ChatSessionCreate(BaseModel):
    repository_id: int

class ChatSessionResponse(BaseModel):
    id: str
    repository_id: int
    created_at: datetime
    messages: List[MessageResponse] = []

    class Config:
        from_attributes = True

# --- Review & Documentation Schemas ---
class ReviewReportResponse(BaseModel):
    id: int
    repository_id: int
    file_path: Optional[str] = None
    report_content: str
    created_at: datetime

    class Config:
        from_attributes = True

class DocumentationResponse(BaseModel):
    id: int
    repository_id: int
    file_path: Optional[str] = None
    doc_content: str
    created_at: datetime

    class Config:
        from_attributes = True
