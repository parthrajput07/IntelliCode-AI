from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.database import engine
from app.models import Base
from app.api import auth, repos, chat, reviews, docs
from loguru import logger

# Automatically create SQLite database tables on startup
try:
    logger.info("Initializing database and creating tables...")
    Base.metadata.create_all(bind=engine)
    logger.info("Database initialized successfully.")
except Exception as e:
    logger.error(f"Failed to initialize database: {e}")

app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json"
)

# Set up CORS middleware
# React dev server runs on http://localhost:5173 by default
origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Connect API routers
app.include_router(auth.router, prefix=f"{settings.API_V1_STR}/auth", tags=["Authentication"])
app.include_router(repos.router, prefix=f"{settings.API_V1_STR}/repos", tags=["Repository Management"])
app.include_router(chat.router, prefix=f"{settings.API_V1_STR}/chat", tags=["RAG Chat"])
app.include_router(reviews.router, prefix=f"{settings.API_V1_STR}/reviews", tags=["Code Review"])
app.include_router(docs.router, prefix=f"{settings.API_V1_STR}/docs", tags=["Documentation"])

@app.get("/health")
def health_check():
    """
    Server health status check.
    """
    return {
        "status": "healthy",
        "app": settings.PROJECT_NAME,
        "mode": "lightweight-local"
    }
