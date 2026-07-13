# IntelliCode AI — Codebase AST Intelligence Workspace

IntelliCode AI is an advanced codebase assistant that clones repositories, parses syntax structure using Python AST and matching algorithms, generates vector embeddings locally using FastEmbed (BGE-M3 model), and integrates Llama 3.2 via Ollama for code chat, reviews, and explanations.

---

## 🛠️ Technology Stack (Lightweight Local Mode)
- **Frontend**: React + TypeScript, Tailwind CSS, Monaco Editor (VS Code inside the browser), React Flow (workspace graph visualization).
- **Backend**: FastAPI, SQLAlchemy (SQLite database), GitPython (cloning), FastEmbed BGE-M3 (ONNX embeddings), local Qdrant client (local disk vector storage).
- **AI Orchestration**: LangChain, ChatOllama connecting to local Llama 3.2.

---

## 🚀 Getting Started

### Prerequisites
Make sure you have the following installed on your laptop:
1. **Node.js** (v18 or v20+) & **npm** (v9+)
2. **Python** (v3.10 to v3.13)
3. **Git**
4. **Ollama for Windows**

### Step 1: Start Ollama & Pull Llama 3.2
1. Open the Ollama application or run `ollama serve` in a terminal.
2. Pull the Llama 3.2 model by running:
   ```cmd
   ollama pull llama3.2
   ```

### Step 2: Start the FastAPI Backend
1. Open a command prompt and navigate to the backend folder:
   ```cmd
   cd backend
   ```
2. Activate the virtual environment:
   ```cmd
   .venv\Scripts\activate
   ```
3. Start the Uvicorn development server:
   ```cmd
   uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
   ```
   The API docs will be available at: http://127.0.0.1:8000/docs

### Step 3: Start the React Frontend
1. Open another command prompt and navigate to the frontend folder:
   ```cmd
   cd frontend
   ```
2. Start the Vite development server:
   ```cmd
   npm run dev
   ```
3. Open your browser and navigate to: http://localhost:5173

---

## 📁 Project Directory Layout
- **`backend/app/`**:
  - `main.py`: Entrypoint, CORS, routers.
  - `config.py`: Port, database, local storage paths, and Ollama configuration.
  - `database.py`: SQLAlchemy SQLite session handlers.
  - `models/`: DB Models (Users, Repositories, ChatSession, ReviewReport, Documentation).
  - `schemas/`: Pydantic input validation and response schemas.
  - `services/`: Core logic (cloning, Pure-Python AST parser, FastEmbed embeddings, Qdrant client, LangChain LLM).
- **`frontend/src/`**:
  - `pages/`: Glassmorphic Login/Signup page and Workspace Dashboard.
  - `components/`: MonacoCodeViewer (editor + AI explanation tabs), DependencyGraph (React Flow tree structures), ChatWindow (semantic chat container).
  - `services/`: Axios HTTP API client hooks.
