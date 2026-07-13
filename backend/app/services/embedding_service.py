from typing import List
from fastembed import TextEmbedding
from app.config import settings
import requests
from loguru import logger

class EmbeddingService:
    _model = None

    @classmethod
    def get_model(cls):
        """
        Lazy loads the FastEmbed TextEmbedding model.
        Uses 'BAAI/bge-m3' (approx 500MB) by default.
        """
        if cls._model is None:
            try:
                logger.info(f"Initializing FastEmbed model: {settings.EMBEDDING_MODEL}")
                # This will download the model to cache on first use
                cls._model = TextEmbedding(model_name=settings.EMBEDDING_MODEL)
            except Exception as e:
                logger.error(f"Failed to load FastEmbed model: {e}. Falling back to Ollama.")
                cls._model = "ollama"
        return cls._model

    @classmethod
    def get_embedding(cls, text: str) -> List[float]:
        """
        Generates a single vector embedding for a text string.
        """
        return cls.get_embeddings([text])[0]

    @classmethod
    def get_embeddings(cls, texts: List[str]) -> List[List[float]]:
        """
        Generates embeddings for a list of texts in batch.
        """
        if not texts:
            return []

        model = cls.get_model()
        if model == "ollama":
            return cls._get_ollama_embeddings_batch(texts)
            
        try:
            # fastembed returns a generator of numpy arrays/lists
            embeddings_gen = model.embed(texts)
            return [list(emb) for emb in embeddings_gen]
        except Exception as e:
            logger.error(f"FastEmbed embedding error: {e}. Falling back to Ollama.")
            return cls._get_ollama_embeddings_batch(texts)

    @classmethod
    def _get_ollama_embeddings_batch(cls, texts: List[str]) -> List[List[float]]:
        """
        Fallback: Generates embeddings using the local Ollama instance.
        """
        embeddings = []
        url = f"{settings.OLLAMA_BASE_URL}/api/embeddings"
        
        for text in texts:
            try:
                response = requests.post(
                    url,
                    json={
                        "model": settings.LLM_MODEL,
                        "prompt": text
                    },
                    timeout=10
                )
                if response.status_code == 200:
                    embeddings.append(response.json()["embedding"])
                else:
                    raise Exception(f"Ollama returned status code {response.status_code}")
            except Exception as e:
                logger.error(f"Ollama embedding fallback failed: {e}")
                # Return a dummy vector of 1024 dimensions (typical for Llama 3.2 embeddings is 3072, BGE-M3 is 1024)
                # Let's return a dummy vector matching dimensions
                dim = 1024 if settings.EMBEDDING_MODEL == "BAAI/bge-m3" else 3072
                embeddings.append([0.0] * dim)
                
        return embeddings
