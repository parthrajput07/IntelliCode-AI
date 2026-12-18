
from typing import List
from app.config import settings
import requests
from loguru import logger


class EmbeddingService:

    @classmethod
    def get_embedding(cls, text: str) -> List[float]:
        return cls.get_embeddings([text])[0]

    @classmethod
    def get_embeddings(cls, texts: List[str]) -> List[List[float]]:
        if not texts:
            return []

        url = f"{settings.OLLAMA_BASE_URL}/api/embed"
        embeddings = []

        try:
            for i in range(0, len(texts), 16):
                batch = texts[i:i + 16]

                response = requests.post(
                    url,
                    json={
                        "model": "bge-m3",
                        "input": batch
                    },
                    timeout=300
                )

                response.raise_for_status()
                vectors = response.json()["embeddings"]

                if len(vectors) != len(batch):
                    raise ValueError("Embedding count mismatch")

                if any(len(v) != 1024 for v in vectors):
                    raise ValueError("Invalid embedding dimensions")

                embeddings.extend(vectors)

                logger.info(
                    f"Generated {len(embeddings)}/{len(texts)} embeddings"
                )

            return embeddings

        except Exception as e:
            logger.error(f"Embedding generation failed: {e}")
            raise
