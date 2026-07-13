from typing import List, Dict, Any
from langchain_ollama import ChatOllama
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_core.messages import SystemMessage, HumanMessage, AIMessage
from app.config import settings
from app.services.qdrant_service import QdrantService
from loguru import logger

class LLMService:
    _llm = None

    @classmethod
    def get_llm(cls) -> ChatOllama:
        """
        Lazy loads the ChatOllama client.
        """
        if cls._llm is None:
            logger.info(f"Initializing ChatOllama LLM connection to {settings.OLLAMA_BASE_URL} (Model: {settings.LLM_MODEL})")
            cls._llm = ChatOllama(
                base_url=settings.OLLAMA_BASE_URL,
                model=settings.LLM_MODEL,
                temperature=0.2
            )
        return cls._llm

    @classmethod
    def chat_with_repo(
        cls, 
        repository_id: int, 
        query: str, 
        history: List[Dict[str, str]], 
        repo_name: str
    ) -> str:
        """
        Retrieves matching code context from Qdrant and queries Llama 3.2.
        Includes chat history for conversation memory.
        """
        # 1. Retrieve relevant code snippets
        logger.info(f"Retrieving context for query: '{query}' in repo_id {repository_id}...")
        hits = QdrantService.search_symbols(repository_id=repository_id, query=query, limit=5)
        
        context_blocks = []
        for hit in hits:
            block = f"--- FILE: {hit['file_path']} | SYMBOL: {hit['name']} ({hit['type']}) ---\n"
            if hit.get("docstring"):
                block += f"// Docs: {hit['docstring']}\n"
            block += hit["code"]
            context_blocks.append(block)

        context_string = "\n\n".join(context_blocks) if context_blocks else "No matching code symbols found in the vector database."

        # 2. Formulate Chat Messages
        system_msg = SystemMessage(content=(
            "You are IntelliCode AI, an expert software developer and codebase assistant.\n"
            f"You are helping a user with their repository named '{repo_name}'.\n\n"
            "Below is the relevant source code retrieved from the repository using semantic search. "
            "Use this code context to answer the user's question accurately. "
            "If the context doesn't contain the answer, use your general knowledge but mention "
            "that it was not found directly in the code context.\n\n"
            f"--- RELEVANT CODE CONTEXT ---\n{context_string}\n"
            "-----------------------------------\n\n"
            "Answer clearly and structure your code suggestions in clean Markdown blocks. "
            "Always specify the file path when referring to files."
        ))

        messages = [system_msg]

        # 3. Add History
        for msg in history:
            if msg["sender"] == "user":
                messages.append(HumanMessage(content=msg["content"]))
            elif msg["sender"] == "ai":
                messages.append(AIMessage(content=msg["content"]))

        # 4. Add Current Query
        messages.append(HumanMessage(content=query))

        # 5. Call LLM
        try:
            llm = cls.get_llm()
            response = llm.invoke(messages)
            return response.content
        except Exception as e:
            logger.error(f"Error calling local Llama 3.2 model: {e}")
            return "Error: Could not connect to local Ollama instance. Please make sure Ollama is running and Llama 3.2 is pulled."

    @classmethod
    def review_code(cls, code_content: str, file_path: str) -> str:
        """
        Performs static code review on a file's content.
        Identifies bugs, architecture improvements, security flaws, and suggests tests.
        """
        prompt = ChatPromptTemplate.from_messages([
            ("system", (
                "You are a Senior Principal Code Reviewer. Review the provided source code "
                "for bugs, logical errors, security vulnerabilities, performance bottlenecks, "
                "readability improvements, and standard best practices. "
                "Format your review report in clean Markdown. Include a summary and separate "
                "bulleted sections for 'Critical Bugs', 'Improvements', and 'Suggested Unit Tests'. "
                "Be constructive, specific, and reference line numbers if possible."
            )),
            ("human", "File Path: {file_path}\n\nCode Content:\n```\n{code_content}\n```")
        ])

        try:
            llm = cls.get_llm()
            chain = prompt | llm
            response = chain.invoke({"file_path": file_path, "code_content": code_content})
            return response.content
        except Exception as e:
            logger.error(f"Error executing code review: {e}")
            return "Error: Could not generate code review report. Ollama connection failed."

    @classmethod
    def explain_code(cls, code_content: str, file_path: str) -> str:
        """
        Generates high-level and detailed documentation explaining the code file.
        """
        prompt = ChatPromptTemplate.from_messages([
            ("system", (
                "You are an expert technical writer. Explain the provided source code. "
                "Describe what the file does, summarize its classes and functions, "
                "outline its main data flow or execution sequence, and highlight its dependencies. "
                "Write in a highly readable, technical, and clean Markdown structure."
            )),
            ("human", "File Path: {file_path}\n\nCode Content:\n```\n{code_content}\n```")
        ])

        try:
            llm = cls.get_llm()
            chain = prompt | llm
            response = chain.invoke({"file_path": file_path, "code_content": code_content})
            return response.content
        except Exception as e:
            logger.error(f"Error explaining code: {e}")
            return "Error: Could not generate code explanation. Ollama connection failed."
