from typing import List, Dict, Any
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, VectorParams, PointStruct, Filter, FieldCondition, MatchValue
from app.config import settings
from app.services.embedding_service import EmbeddingService
from loguru import logger
import uuid

class QdrantService:
    _client = None
    COLLECTION_NAME = "code_symbols"

    @classmethod
    def get_client(cls) -> QdrantClient:
        """
        Lazy loads the local-disk QdrantClient.
        """
        if cls._client is None:
            logger.info(f"Initializing local Qdrant Client at: {settings.QDRANT_STORAGE_PATH}")
            cls._client = QdrantClient(path=settings.QDRANT_STORAGE_PATH)
            cls._ensure_collection_exists()
        return cls._client

    @classmethod
    def _ensure_collection_exists(cls):
        """
        Ensures the code_symbols collection exists with the correct vector size.
        BAAI/bge-m3 output dimension is 1024.
        """
        client = cls._client
        # Get embedding dimension dynamically on startup
        dummy_vector = EmbeddingService.get_embedding("test")
        vector_dim = len(dummy_vector)
        logger.info(f"Detected embedding vector dimension: {vector_dim}")

        try:
            collections = client.get_collections().collections
            exists = any(c.name == cls.COLLECTION_NAME for c in collections)
            
            if not exists:
                logger.info(f"Creating vector collection '{cls.COLLECTION_NAME}'...")
                client.create_collection(
                    collection_name=cls.COLLECTION_NAME,
                    vectors_config=VectorParams(
                        size=vector_dim,
                        distance=Distance.COSINE
                    )
                )
        except Exception as e:
            logger.error(f"Error checking/creating Qdrant collection: {e}")

    @classmethod
    def index_repository_symbols(cls, repository_id: int, symbols: List[Dict[str, Any]], file_path: str):
        """
        Generates embeddings for code symbols and upserts them into Qdrant.
        """
        client = cls.get_client()
        if not symbols:
            return

        # Prepare payloads and texts to embed
        points = []
        texts_to_embed = []
        payloads = []

        for sym in symbols:
            # We embed a combination of symbol name, type, docstring and code
            context_text = f"File: {file_path}\nSymbol: {sym['name']} ({sym['type']})\n"
            if sym.get('docstring'):
                context_text += f"Documentation: {sym['docstring']}\n"
            context_text += f"Code:\n{sym['code']}"

            texts_to_embed.append(context_text)
            payloads.append({
                "repository_id": repository_id,
                "name": sym["name"],
                "type": sym["type"],
                "file_path": file_path,
                "start_line": sym["start_line"],
                "end_line": sym["end_line"],
                "code": sym["code"],
                "docstring": sym.get("docstring", "")
            })

        # Generate embeddings in batch
        logger.info(f"Generating embeddings for {len(texts_to_embed)} symbols in '{file_path}'...")
        embeddings = EmbeddingService.get_embeddings(texts_to_embed)

        for i, vector in enumerate(embeddings):
            # Create a deterministic UUID based on repo_id, file_path and symbol name/lines
            namespace = uuid.NAMESPACE_DNS
            sym_id = uuid.uuid5(
                namespace, 
                f"{repository_id}:{file_path}:{payloads[i]['name']}:{payloads[i]['start_line']}"
            )
            
            points.append(PointStruct(
                id=str(sym_id),
                vector=vector,
                payload=payloads[i]
            ))

        # Upsert in chunks to avoid payload size limit issues
        chunk_size = 50
        for idx in range(0, len(points), chunk_size):
            chunk = points[idx:idx + chunk_size]
            client.upsert(
                collection_name=cls.COLLECTION_NAME,
                points=chunk
            )
        logger.info(f"Indexed {len(points)} symbols successfully for file: {file_path}")

    @classmethod
    def search_symbols(cls, repository_id: int, query: str, limit: int = 5) -> List[Dict[str, Any]]:
        """
        Searches for code symbols matching the query within a specific repository.
        """
        client = cls.get_client()
        query_vector = EmbeddingService.get_embedding(query)

        # Scopes search to the specified repository
        search_filter = Filter(
            must=[
                FieldCondition(
                    key="repository_id",
                    match=MatchValue(value=repository_id)
                )
            ]
        )

        try:
            results = client.search(
                collection_name=cls.COLLECTION_NAME,
                query_vector=query_vector,
                query_filter=search_filter,
                limit=limit
            )
            
            hits = []
            for hit in results:
                payload = hit.payload
                payload["score"] = hit.score
                hits.append(payload)
            return hits
        except Exception as e:
            logger.error(f"Qdrant search error: {e}")
            return []

    @classmethod
    def delete_repository_data(cls, repository_id: int):
        """
        Deletes all indexed symbols for a specific repository.
        """
        client = cls.get_client()
        try:
            client.delete(
                collection_name=cls.COLLECTION_NAME,
                points_selector=Filter(
                    must=[
                        FieldCondition(
                            key="repository_id",
                            match=MatchValue(value=repository_id)
                        )
                    ]
                )
            )
            logger.info(f"Deleted vector indices for repository: {repository_id}")
        except Exception as e:
            logger.error(f"Failed to delete repository indices: {e}")
