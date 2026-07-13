import os
import re
import ast
from typing import List, Dict, Any, Optional

class ParserService:
    @classmethod
    def parse_code_to_symbols(cls, code_content: str, filename: str) -> List[Dict[str, Any]]:
        """
        Parses source code and extracts symbols.
        Uses Python AST for Python files, and brace-matching regex for other languages.
        """
        _, ext = os.path.splitext(filename)
        ext = ext.lower()

        if ext == '.py':
            return cls._parse_python(code_content, filename)
        elif ext in ['.js', '.jsx', '.ts', '.tsx', '.java', '.go', '.rs', '.cpp', '.h', '.cs', '.cc']:
            return cls._parse_brace_languages(code_content, filename)
        else:
            # Fallback for HTML, CSS, Markdown, etc.: return whole file as one symbol
            return cls._get_file_fallback(code_content, filename)

    @classmethod
    def _get_file_fallback(cls, code_content: str, filename: str) -> List[Dict[str, Any]]:
        lines = code_content.splitlines()
        return [{
            "name": os.path.basename(filename),
            "type": "file",
            "start_line": 1,
            "end_line": max(1, len(lines)),
            "code": code_content,
            "docstring": ""
        }]

    @classmethod
    def _parse_python(cls, code_content: str, filename: str) -> List[Dict[str, Any]]:
        symbols = []
        try:
            tree = ast.parse(code_content)
        except Exception:
            return cls._get_file_fallback(code_content, filename)

        lines = code_content.splitlines()

        def get_snippet(start_line: int, end_line: int) -> str:
            # ast lines are 1-indexed, end_line is inclusive in ast
            return "\n".join(lines[start_line - 1:end_line])

        class ASTVisitor(ast.NodeVisitor):
            def visit_ClassDef(self, node):
                start = node.lineno
                end = getattr(node, 'end_lineno', len(lines))
                doc = ast.get_docstring(node) or ""
                symbols.append({
                    "name": node.name,
                    "type": "class",
                    "start_line": start,
                    "end_line": end,
                    "code": get_snippet(start, end),
                    "docstring": doc
                })
                self.generic_visit(node)

            def visit_FunctionDef(self, node):
                self._handle_func(node)
                self.generic_visit(node)

            def visit_AsyncFunctionDef(self, node):
                self._handle_func(node)
                self.generic_visit(node)

            def _handle_func(self, node):
                # Check parent context to differentiate between function and method
                parent_class = None
                # We can determine if it's a method if the parent node in traversal was a class,
                # but for simplicity, if we walk, we can just check function names.
                start = node.lineno
                end = getattr(node, 'end_lineno', len(lines))
                doc = ast.get_docstring(node) or ""
                
                # Simple heuristic: if function is defined inside a ClassDef node
                symbols.append({
                    "name": node.name,
                    "type": "function",
                    "start_line": start,
                    "end_line": end,
                    "code": get_snippet(start, end),
                    "docstring": doc
                })

        visitor = ASTVisitor()
        visitor.visit(tree)

        if not symbols:
            return cls._get_file_fallback(code_content, filename)
        return symbols

    @classmethod
    def _parse_brace_languages(cls, code_content: str, filename: str) -> List[Dict[str, Any]]:
        """
        Parses languages that use curly braces {} for block definitions
        (JS, TS, C++, Java, Go, Rust, C#).
        Finds declarations using regex and extracts blocks by matching braces.
        """
        symbols = []
        lines = code_content.splitlines()
        
        # Regex patterns to find definitions
        patterns = [
            # 1. Classes: e.g. class MyClass, struct MyStruct, interface MyInterface
            (r'\b(class|struct|interface)\s+(\w+)', 'class'),
            # 2. Functions: e.g. function fnName, async function fnName, func fnName (Go), fn fnName (Rust)
            (r'\b(function|func|fn)\s+(\w+)\s*\(', 'function'),
            # 3. Arrow Functions: e.g. const myFunction = (args) => {
            (r'\b(const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?\(.*?\)\s*=>\s*\{', 'function'),
            # 4. Methods / Standard Class Functions: e.g. myMethod(arg1, arg2) {
            (r'^\s*(?:public|private|protected|static|async|get|set)?\s*(\w+)\s*\(.*?\)\s*\{', 'method')
        ]

        for i, line in enumerate(lines):
            # Skip comments
            trimmed = line.strip()
            if trimmed.startswith('//') or trimmed.startswith('/*') or trimmed.startswith('*'):
                continue
                
            for pattern, sym_type in patterns:
                match = re.search(pattern, line)
                if match:
                    # Determine symbol name
                    # For class, function, arrow: name is second group
                    # For method: name is first group
                    if sym_type == 'method':
                        name = match.group(1)
                        if name in ('if', 'for', 'while', 'switch', 'catch', 'function'):
                            continue # Ignore control flow
                    else:
                        name = match.group(2) if len(match.groups()) >= 2 else match.group(1)

                    # Extract body by matching curly braces
                    start_line = i + 1
                    end_line = cls._find_matching_brace_line(lines, i)
                    
                    if end_line > start_line:
                        code_snippet = "\n".join(lines[start_line - 1:end_line])
                        
                        # Extract preceding comments as docstring
                        docstring = cls._get_preceding_comments(lines, start_line - 1)

                        symbols.append({
                            "name": name,
                            "type": sym_type,
                            "start_line": start_line,
                            "end_line": end_line,
                            "code": code_snippet,
                            "docstring": docstring
                        })
                        break # Move to next line once a match is found for this line

        if not symbols:
            return cls._get_file_fallback(code_content, filename)
        return symbols

    @staticmethod
    def _find_matching_brace_line(lines: List[str], start_idx: int) -> int:
        """
        Finds the closing brace line starting from start_idx.
        """
        brace_count = 0
        has_opened = False
        
        for i in range(start_idx, len(lines)):
            line = lines[i]
            # Simple character scanning (ignores braces inside strings/comments for simplicity, but robust enough)
            # Remove string literals and comments for brace counting
            cleaned_line = re.sub(r'".*?"|\'.*?\'|//.*|/\*.*?\*/', '', line)
            
            for char in cleaned_line:
                if char == '{':
                    brace_count += 1
                    has_opened = True
                elif char == '}':
                    brace_count -= 1
                    
            if has_opened and brace_count <= 0:
                return i + 1 # 1-indexed line number
                
        return len(lines)

    @staticmethod
    def _get_preceding_comments(lines: List[str], start_idx: int) -> str:
        """
        Retrieves comments immediately preceding a declaration.
        """
        comments = []
        # Look backwards from the line before start_idx
        idx = start_idx - 1
        while idx >= 0:
            line = lines[idx].strip()
            if line.startswith('//'):
                comments.insert(0, line.lstrip('/ '))
            elif line.endswith('*/'):
                # Extract block comment contents
                block = []
                while idx >= 0:
                    l = lines[idx].strip()
                    block.insert(0, l)
                    if l.startswith('/*'):
                        break
                    idx -= 1
                comments_text = "\n".join(block)
                comments.insert(0, re.sub(r'/\*|\*/|\*', '', comments_text).strip())
                break
            else:
                break
            idx -= 1
        return "\n".join(comments).strip()
