import os
import shutil
import git
from typing import List, Dict, Any, Optional

class GitService:
    @staticmethod
    def clone_repository(clone_url: str, dest_path: str, branch: str = "main") -> str:
        """
        Clones a remote repository to the local destination folder.
        If the directory exists, removes it first to allow clean cloning.
        Returns the latest commit hash.
        """
        if os.path.exists(dest_path):
            try:
                shutil.rmtree(dest_path)
            except Exception as e:
                # Windows directory lock issues sometimes happen, try another method
                import subprocess
                subprocess.run(f'rmdir /s /q "{dest_path}"', shell=True)
                
        repo = git.Repo.clone_from(clone_url, dest_path, branch=branch)
        latest_commit = repo.head.commit.hexsha
        return latest_commit

    @staticmethod
    def get_latest_commit(repo_path: str) -> Optional[str]:
        """
        Retrieves the latest commit hash for a local repository.
        """
        try:
            repo = git.Repo(repo_path)
            return repo.head.commit.hexsha
        except Exception:
            return None

    @staticmethod
    def should_ignore(path: str) -> bool:
        """
        Determines whether a file or directory should be ignored.
        Ignores dependency folders, lockfiles, and common build outputs.
        """
        ignored_parts = {
            ".git", "node_modules", "__pycache__", ".venv", "venv", 
            "env", "dist", "build", "target", ".idea", ".vscode", 
            ".pytest_cache", ".mypy_cache", ".next", ".nuxt", "out"
        }
        ignored_extensions = {
            ".png", ".jpg", ".jpeg", ".gif", ".ico", ".svg", ".pdf", 
            ".zip", ".tar", ".gz", ".7z", ".rar", ".mp3", ".mp4", 
            ".exe", ".bin", ".db", ".sqlite", ".dll", ".so", ".dylib",
            ".woff", ".woff2", ".eot", ".ttf"
        }
        ignored_files = {
            "package-lock.json", "yarn.lock", "pnpm-lock.yaml", 
            "poetry.lock", "Cargo.lock", "Pipfile.lock"
        }
        
        parts = path.replace("\\", "/").split("/")
        # Check if any folder in the path is ignored
        for part in parts:
            if part in ignored_parts:
                return True
                
        # Check file extension or filename
        filename = parts[-1]
        if filename in ignored_files:
            return True
            
        _, ext = os.path.splitext(filename)
        if ext.lower() in ignored_extensions:
            return True
            
        return False

    @classmethod
    def list_files_flat(cls, repo_path: str) -> List[Dict[str, Any]]:
        """
        Recursively lists all files in the repository as a flat list of metadata.
        """
        file_list = []
        for root, dirs, files in os.walk(repo_path):
            for file in files:
                abs_path = os.path.join(root, file)
                rel_path = os.path.relpath(abs_path, repo_path)
                
                if cls.should_ignore(rel_path):
                    continue
                    
                try:
                    size = os.path.getsize(abs_path)
                    # Check if file is readable text (simple check)
                    with open(abs_path, 'r', encoding='utf-8', errors='ignore') as f:
                        f.read(1024) # Try reading the start of the file
                        
                    file_list.append({
                        "name": file,
                        "path": rel_path.replace("\\", "/"),
                        "size": size,
                        "is_dir": False
                    })
                except Exception:
                    # Ignore binary or unreadable files
                    continue
        return file_list

    @classmethod
    def get_repo_structure_tree(cls, repo_path: str) -> Dict[str, Any]:
        """
        Returns the repository directory structure as a nested tree (useful for sidebar views).
        """
        tree = {"name": os.path.basename(repo_path), "path": "", "is_dir": True, "children": []}
        
        def add_to_tree(node: Dict[str, Any], parts: List[str], rel_path: str, is_dir: bool, size: int):
            if not parts:
                return
                
            current_part = parts[0]
            # Find if current_part exists in children
            child = next((c for c in node["children"] if c["name"] == current_part), None)
            
            if not child:
                child_path = rel_path
                if len(parts) > 1:
                    # It's an intermediate directory
                    child_path = rel_path.split(current_part)[0] + current_part
                
                child = {
                    "name": current_part,
                    "path": child_path.replace("\\", "/"),
                    "is_dir": is_dir if len(parts) == 1 else True,
                    "children": [] if (len(parts) > 1 or is_dir) else None
                }
                if len(parts) == 1 and not is_dir:
                    child["size"] = size
                node["children"].append(child)
                
            if len(parts) > 1:
                add_to_tree(child, parts[1:], rel_path, is_dir, size)

        # List files and directories
        for root, dirs, files in os.walk(repo_path):
            # Prune ignored directories in os.walk to speed up traversal
            dirs[:] = [d for d in dirs if not cls.should_ignore(os.path.relpath(os.path.join(root, d), repo_path))]
            
            for file in files:
                abs_path = os.path.join(root, file)
                rel_path = os.path.relpath(abs_path, repo_path)
                if cls.should_ignore(rel_path):
                    continue
                size = os.path.getsize(abs_path)
                parts = rel_path.replace("\\", "/").split("/")
                add_to_tree(tree, parts, rel_path, is_dir=False, size=size)

        return tree

    @staticmethod
    def read_file_content(repo_path: str, file_path: str) -> str:
        """
        Reads and returns the content of a specific file inside the repository.
        """
        abs_path = os.path.abspath(os.path.join(repo_path, file_path))
        # Ensure target file is inside repository directory (security check)
        if not abs_path.startswith(os.path.abspath(repo_path)):
            raise ValueError("Access Denied: Path traversal detected.")
            
        if not os.path.exists(abs_path):
            raise FileNotFoundError(f"File not found: {file_path}")
            
        with open(abs_path, "r", encoding="utf-8", errors="ignore") as f:
            return f.read()
