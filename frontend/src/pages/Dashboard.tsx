import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  GitBranch, GitCommit, LogOut, Plus, 
  Terminal, Trash2, Code, Network, MessageSquare, ChevronRight, 
  ChevronDown, Folder, File, Cpu, Loader2, Sparkles, AlertCircle
} from 'lucide-react';
import { authAPI, reposAPI } from '../services/api';
import { MonacoCodeViewer } from '../components/MonacoCodeViewer';
import { DependencyGraph } from '../components/DependencyGraph';
import { ChatWindow } from '../components/ChatWindow';

export const Dashboard: React.FC = () => {
  const [repos, setRepos] = useState<any[]>([]);
  const [selectedRepo, setSelectedRepo] = useState<any>(null);
  const [fileTree, setFileTree] = useState<any>(null);
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({});
  
  // Active selected file details
  const [selectedFilePath, setSelectedFilePath] = useState<string>('');
  const [selectedFileContent, setSelectedFileContent] = useState<string>('');
  const [fileLoading, setFileLoading] = useState<boolean>(false);

  // Tab view: 'editor' | 'graph'
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<'editor' | 'graph'>('editor');
  
  // Modals & Chat Toggles
  const [isImportModalOpen, setIsImportModalOpen] = useState<boolean>(false);
  const [isChatOpen, setIsChatOpen] = useState<boolean>(true);
  
  // Clone Form States
  const [cloneUrl, setCloneUrl] = useState<string>('');
  const [repoName, setRepoName] = useState<string>('');
  const [branchName, setBranchName] = useState<string>('main');
  const [importing, setImporting] = useState<boolean>(false);
  const [importError, setImportError] = useState<string>('');

  const navigate = useNavigate();

  // Load repositories on startup
  const loadRepositories = useCallback(async () => {
    try {
      const data = await reposAPI.list();
      setRepos(data);
      
      // If a repository is currently selected, refresh its details to capture indexing status changes
      if (selectedRepo) {
        const updated = data.find((r: any) => r.id === selectedRepo.id);
        if (updated) {
          setSelectedRepo(updated);
          // If repo just became ready, load its file tree
          if (updated.status === 'ready' && selectedRepo.status !== 'ready') {
            loadFileTree(updated.id);
          }
        }
      }
    } catch (err) {
      console.error("Failed to load repositories:", err);
    }
  }, [selectedRepo]);

  useEffect(() => {
    if (!authAPI.isAuthenticated()) {
      navigate('/login');
    } else {
      loadRepositories();
    }
  }, [navigate]);

  // Status Polling for cloning/indexing repositories
  useEffect(() => {
    const isAnyIndexing = repos.some(r => r.status === 'cloning' || r.status === 'indexing' || r.status === 'pending');
    if (isAnyIndexing) {
      const interval = setInterval(() => {
        loadRepositories();
      }, 3000);
      return () => clearInterval(interval);
    }
  }, [repos, loadRepositories]);

  const loadFileTree = async (repoId: number) => {
    try {
      const tree = await reposAPI.getTree(repoId);
      setFileTree(tree);
      // Auto expand root node
      setExpandedNodes({ "": true });
    } catch (err) {
      console.error("Failed to load file tree:", err);
    }
  };

  const handleSelectRepository = (repo: any) => {
    setSelectedRepo(repo);
    setSelectedFilePath('');
    setSelectedFileContent('');
    setFileTree(null);
    if (repo.status === 'ready') {
      loadFileTree(repo.id);
    }
  };

  const handleImportRepository = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportError('');
    setImporting(true);

    try {
      const newRepo = await reposAPI.clone(cloneUrl, repoName, branchName);
      setRepos(prev => [...prev, newRepo]);
      setIsImportModalOpen(false);
      setCloneUrl('');
      setRepoName('');
      
      // Select the newly importing repo
      setSelectedRepo(newRepo);
    } catch (err: any) {
      setImportError(err.response?.data?.detail || 'Failed to import repository. Verify the GitHub URL and branch.');
    } finally {
      setImporting(false);
    }
  };

  const handleDeleteRepository = async (repoId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm("Are you sure you want to delete this repository, its vector index, and all chat history?")) return;

    try {
      await reposAPI.delete(repoId);
      setRepos(prev => prev.filter(r => r.id !== repoId));
      if (selectedRepo?.id === repoId) {
        setSelectedRepo(null);
        setFileTree(null);
        setSelectedFilePath('');
        setSelectedFileContent('');
      }
    } catch (err) {
      console.error("Failed to delete repository:", err);
    }
  };

  const handleFileClick = async (filePath: string) => {
    if (!selectedRepo) return;
    setSelectedFilePath(filePath);
    setFileLoading(true);
    try {
      const data = await reposAPI.getFile(selectedRepo.id, filePath);
      setSelectedFileContent(data.content);
    } catch (err) {
      setSelectedFileContent("Failed to load file content.");
    } finally {
      setFileLoading(false);
    }
  };

  const toggleNode = (nodePath: string) => {
    setExpandedNodes(prev => ({
      ...prev,
      [nodePath]: !prev[nodePath]
    }));
  };

  const handleLogout = () => {
    authAPI.logout();
  };

  // Convert nested tree to flat list of files for the DependencyGraph component
  const getFlatFileList = (node: any): any[] => {
    if (!node) return [];
    let list: any[] = [];
    
    const traverse = (n: any) => {
      if (!n.is_dir) {
        list.push({
          name: n.name,
          path: n.path,
          size: n.size || 0
        });
      }
      if (n.children) {
        n.children.forEach((child: any) => traverse(child));
      }
    };
    
    traverse(node);
    return list;
  };

  // Recursive Tree Node Renderer for File Explorer
  const renderTreeNode = (node: any, depth = 0) => {
    if (!node) return null;

    const isDir = node.is_dir;
    const isExpanded = !!expandedNodes[node.path];
    const paddingLeft = `${depth * 12 + 8}px`;

    if (isDir) {
      return (
        <div key={node.path} className="select-none">
          <button
            onClick={() => toggleNode(node.path)}
            style={{ paddingLeft }}
            className="w-full flex items-center py-1 hover:bg-dark-card/40 text-left text-xs font-mono text-gray-300 transition-all rounded"
          >
            <span className="text-dark-muted mr-1">
              {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </span>
            <Folder size={14} className="text-neon-purple/80 mr-1.5 shrink-0" />
            <span className="truncate">{node.name}</span>
          </button>
          
          {isExpanded && node.children && (
            <div className="mt-0.5">
              {node.children.map((child: any) => renderTreeNode(child, depth + 1))}
            </div>
          )}
        </div>
      );
    } else {
      const isSelected = selectedFilePath === node.path;
      return (
        <button
          key={node.path}
          onClick={() => handleFileClick(node.path)}
          style={{ paddingLeft: `${depth * 12 + 20}px` }}
          className={`w-full flex items-center py-1 hover:bg-dark-card/40 text-left text-xs font-mono transition-all rounded ${isSelected ? 'bg-neon-teal/10 text-neon-teal border-l-2 border-neon-teal pl-[18px]' : 'text-gray-400'}`}
        >
          <File size={13} className="text-neon-teal/70 mr-1.5 shrink-0" />
          <span className="truncate">{node.name}</span>
        </button>
      );
    }
  };

  return (
    <div className="min-h-screen bg-dark-bg flex flex-col relative overflow-hidden">
      
      {/* Top Navbar */}
      <header className="h-14 border-b border-dark-border bg-dark-card/45 backdrop-blur-md px-6 flex items-center justify-between relative z-20">
        <div className="flex items-center space-x-3">
          <div className="h-8 w-8 rounded-xl bg-neon-purple/15 border border-neon-purple/40 flex items-center justify-center text-neon-purple">
            <Cpu size={16} />
          </div>
          <span className="font-bold text-white font-sans text-sm tracking-wide">
            IntelliCode <span className="text-neon-teal">AI</span>
          </span>
          <span className="px-2 py-0.5 rounded bg-dark-bg border border-dark-border text-[9px] font-mono text-dark-muted uppercase">Workspace v1.0</span>
        </div>

        <div className="flex items-center space-x-4">
          <span className="text-xs text-dark-muted font-mono bg-dark-bg/60 px-3 py-1.5 rounded-lg border border-dark-border">
            Session: <span className="text-neon-purple font-semibold">{authAPI.getCurrentUser()?.email}</span>
          </span>
          <button 
            onClick={handleLogout}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-dark-card hover:bg-neon-pink/10 hover:text-neon-pink text-dark-muted rounded-xl border border-dark-border hover:border-neon-pink/40 text-xs transition-all cursor-pointer font-medium"
          >
            <LogOut size={13} />
            <span>Terminate</span>
          </button>
        </div>
      </header>

      {/* Main Layout Area */}
      <div className="flex-1 flex min-h-0 relative z-10">
        
        {/* Left Side Repository and File Sidebar */}
        <aside className="w-64 border-r border-dark-border bg-dark-card/25 backdrop-blur-sm flex flex-col shrink-0">
          
          {/* Repository Section */}
          <div className="p-4 border-b border-dark-border">
            <div className="flex justify-between items-center mb-3">
              <span className="text-[10px] font-mono uppercase text-dark-muted tracking-wider font-semibold">Repositories</span>
              <button
                onClick={() => setIsImportModalOpen(true)}
                className="p-1 hover:bg-neon-purple/20 border border-dark-border hover:border-neon-purple/50 rounded-lg text-neon-purple transition-all"
                title="Import Git Repository"
              >
                <Plus size={14} />
              </button>
            </div>
            
            {/* Repo Listing */}
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {repos.length === 0 ? (
                <div className="text-center py-4 border border-dashed border-dark-border rounded-xl">
                  <span className="text-[10px] text-dark-muted">No repositories imported.</span>
                </div>
              ) : (
                repos.map((repo) => {
                  const isSelected = selectedRepo?.id === repo.id;
                  const isBusy = repo.status === 'cloning' || repo.status === 'indexing' || repo.status === 'pending';
                  
                  return (
                    <div
                      key={repo.id}
                      onClick={() => !isBusy && handleSelectRepository(repo)}
                      className={`group flex items-center justify-between p-2 rounded-xl border text-xs font-medium cursor-pointer transition-all ${isSelected ? 'bg-neon-purple/10 border-neon-purple/60 text-white' : 'bg-dark-card/40 border-dark-border text-gray-400 hover:text-white'}`}
                    >
                      <div className="flex items-center space-x-2 min-w-0">
                        {isBusy ? (
                          <Loader2 size={13} className="text-neon-purple animate-spin" />
                        ) : (
                          <div className={`h-1.5 w-1.5 rounded-full ${repo.status === 'ready' ? 'bg-neon-green' : 'bg-neon-pink'}`} />
                        )}
                        <span className="truncate font-sans">{repo.name}</span>
                      </div>
                      
                      <div className="flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition-all">
                        {isBusy && (
                          <span className="text-[8px] text-neon-purple font-mono animate-pulse uppercase mr-1">{repo.status}</span>
                        )}
                        <button
                          onClick={(e) => handleDeleteRepository(repo.id, e)}
                          className="p-1 hover:bg-neon-pink/20 hover:text-neon-pink rounded text-dark-muted transition-all"
                          title="Delete index"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* File Explorer Section */}
          <div className="flex-1 flex flex-col min-h-0">
            <div className="px-4 py-2.5 border-b border-dark-border bg-dark-bg/30">
              <span className="text-[10px] font-mono uppercase text-dark-muted tracking-wider font-semibold">Workspace Explorer</span>
            </div>
            
            <div className="flex-1 overflow-y-auto p-3">
              {selectedRepo ? (
                selectedRepo.status === 'ready' ? (
                  fileTree ? (
                    <div className="space-y-0.5">
                      {fileTree.children && fileTree.children.map((child: any) => renderTreeNode(child))}
                    </div>
                  ) : (
                    <div className="flex justify-center items-center h-20 text-dark-muted text-[10px]">
                      <Loader2 size={14} className="animate-spin mr-1.5 text-neon-purple" />
                      <span>Loading structure...</span>
                    </div>
                  )
                ) : (
                  <div className="text-center py-8 px-4 border border-dashed border-dark-border rounded-xl">
                    <Loader2 size={24} className="animate-spin mx-auto text-neon-purple mb-2" />
                    <span className="text-[10px] text-dark-muted block">Indexing repository structure. Status: <span className="text-neon-purple font-bold uppercase">{selectedRepo.status}</span></span>
                  </div>
                )
              ) : (
                <div className="text-center py-12 text-dark-muted text-xs font-mono">
                  Select a repository to explore files
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Center Panel: Tab Workspace */}
        <main className="flex-1 flex flex-col min-w-0 bg-dark-bg/10 relative p-4 space-y-4">
          
          {selectedRepo ? (
            <>
              {/* Workspace Navigation Bar */}
              <div className="flex justify-between items-center px-2 shrink-0">
                <div className="flex items-center space-x-1 bg-dark-card p-1 rounded-xl border border-dark-border">
                  <button
                    onClick={() => setActiveWorkspaceTab('editor')}
                    className={`flex items-center space-x-1.5 px-4 py-1.5 text-xs rounded-lg transition-all font-semibold ${activeWorkspaceTab === 'editor' ? 'bg-neon-teal text-dark-bg font-bold shadow-glow-teal' : 'text-dark-muted hover:text-white'}`}
                  >
                    <Code size={14} />
                    <span>Workspace Editor</span>
                  </button>
                  <button
                    onClick={() => setActiveWorkspaceTab('graph')}
                    className={`flex items-center space-x-1.5 px-4 py-1.5 text-xs rounded-lg transition-all font-semibold ${activeWorkspaceTab === 'graph' ? 'bg-neon-purple text-white font-bold shadow-glow-purple' : 'text-dark-muted hover:text-white'}`}
                  >
                    <Network size={14} />
                    <span>Dependency Graph</span>
                  </button>
                </div>

                <div className="flex items-center space-x-3 text-xs text-dark-muted font-mono">
                  <div className="flex items-center space-x-1">
                    <GitBranch size={13} className="text-neon-purple" />
                    <span>{selectedRepo.branch}</span>
                  </div>
                  <div className="flex items-center space-x-1 bg-dark-card border border-dark-border px-2.5 py-1 rounded-lg">
                    <GitCommit size={13} className="text-neon-teal" />
                    <span className="max-w-[70px] truncate">{selectedRepo.latest_commit || 'uncommitted'}</span>
                  </div>
                  
                  {/* Chat Toggle Button */}
                  <button
                    onClick={() => setIsChatOpen(!isChatOpen)}
                    className={`flex items-center space-x-1 px-3 py-1.5 rounded-lg border transition-all ${isChatOpen ? 'bg-neon-purple/20 border-neon-purple/50 text-neon-purple' : 'bg-dark-card border-dark-border text-dark-muted hover:text-white'}`}
                  >
                    <MessageSquare size={13} />
                    <span>{isChatOpen ? 'Hide Assistant' : 'Show Assistant'}</span>
                  </button>
                </div>
              </div>

              {/* Tab Workspace Panels */}
              <div className="flex-1 min-h-0 relative">
                {activeWorkspaceTab === 'editor' ? (
                  selectedFilePath ? (
                    fileLoading ? (
                      <div className="flex flex-col items-center justify-center h-full space-y-3 glass rounded-xl">
                        <Loader2 size={36} className="text-neon-teal animate-spin" />
                        <span className="text-sm text-dark-muted font-mono">Fetching raw code...</span>
                      </div>
                    ) : (
                      <MonacoCodeViewer 
                        repoId={selectedRepo.id} 
                        filePath={selectedFilePath} 
                        codeContent={selectedFileContent} 
                      />
                    )
                  ) : (
                    <div className="flex flex-col items-center justify-center h-full space-y-4 glass rounded-xl border-dashed">
                      <Code size={40} className="text-dark-border animate-pulse" />
                      <div className="text-center">
                        <p className="text-sm font-bold text-white">No file opened</p>
                        <p className="text-xs text-dark-muted mt-1 max-w-xs">Double click or click any file inside the workspace explorer to load it into the editor.</p>
                      </div>
                    </div>
                  )
                ) : (
                  <DependencyGraph files={getFlatFileList(fileTree)} />
                )}
              </div>
            </>
          ) : (
            // No Selected Repo: Landing Panel
            <div className="flex-1 flex flex-col justify-center items-center max-w-4xl mx-auto space-y-8 p-6 text-center">
              
              <div className="space-y-3">
                <div className="h-16 w-16 mx-auto rounded-3xl bg-neon-purple/15 border border-neon-purple/40 flex items-center justify-center text-neon-purple animate-bounce">
                  <Sparkles size={32} />
                </div>
                <h1 className="text-3xl font-extrabold tracking-tight text-white">
                  Semantics, AST & RAG Playground
                </h1>
                <p className="text-sm text-dark-muted max-w-lg mx-auto">
                  Clone repositories, index code structures with Tree-sitter, run local vector semantic searches, and get reviews or code answers using local Llama 3.2.
                </p>
              </div>

              {/* Quick Actions Card */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full max-w-2xl">
                <div 
                  onClick={() => setIsImportModalOpen(true)}
                  className="p-6 rounded-2xl glass hover:glass-glowing-purple text-left cursor-pointer transition-all group scale-100 hover:scale-[1.02]"
                >
                  <Plus size={24} className="text-neon-purple mb-4 group-hover:animate-spin" />
                  <h3 className="text-sm font-bold text-white mb-1">Import Repository</h3>
                  <p className="text-xs text-dark-muted leading-relaxed">Clone a repository from GitHub to analyze its AST structures and index it in Qdrant.</p>
                </div>
                
                <div className="p-6 rounded-2xl glass hover:glass-glowing-teal text-left relative overflow-hidden">
                  <Terminal size={24} className="text-neon-teal mb-4" />
                  <h3 className="text-sm font-bold text-white mb-1">Environment Configuration</h3>
                  <p className="text-xs text-dark-muted leading-relaxed">
                    Database: <span className="text-neon-teal font-semibold font-mono">SQLite (Local)</span><br />
                    Vector Engine: <span className="text-neon-teal font-semibold font-mono">Qdrant client (Local Disk)</span><br />
                    Intelligence: <span className="text-neon-purple font-semibold font-mono">Ollama - Llama 3.2</span>
                  </p>
                </div>
              </div>

            </div>
          )}
        </main>

        {/* Collapsible Right Sidebar: RAG Chat */}
        {selectedRepo && isChatOpen && (
          <aside className="w-80 border-l border-dark-border bg-dark-card/25 backdrop-blur-sm p-4 shrink-0 h-full flex flex-col">
            <ChatWindow repoId={selectedRepo.id} repoName={selectedRepo.name} />
          </aside>
        )}

      </div>

      {/* Import Repository Dialog (Modal) */}
      {isImportModalOpen && (
        <div className="fixed inset-0 bg-dark-bg/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md glass-glowing-purple rounded-2xl p-6 relative">
            <h2 className="text-lg font-bold text-white mb-2 flex items-center space-x-2">
              <Plus className="text-neon-purple" size={18} />
              <span>Import GitHub Repository</span>
            </h2>
            <p className="text-xs text-dark-muted mb-6">Enter a public git URL. The platform will clone it and extract symbols to generate vector embeddings in the background.</p>

            {importError && (
              <div className="mb-4 p-3 rounded-lg bg-neon-pink/15 border border-neon-pink/40 text-xs text-neon-pink flex items-center space-x-2">
                <AlertCircle size={14} className="shrink-0" />
                <span>{importError}</span>
              </div>
            )}

            <form onSubmit={handleImportRepository} className="space-y-4">
              <div className="space-y-1">
                <label className="text-[9px] font-mono uppercase text-dark-muted font-semibold tracking-wider">GitHub Repository URL</label>
                <input
                  type="url"
                  required
                  value={cloneUrl}
                  onChange={(e) => setCloneUrl(e.target.value)}
                  placeholder="https://github.com/owner/repository.git"
                  className="w-full px-4 py-2.5 text-sm bg-dark-bg/80 border border-dark-border focus:border-neon-purple rounded-xl text-white focus:outline-none transition-all"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[9px] font-mono uppercase text-dark-muted font-semibold tracking-wider">Display Name (Optional)</label>
                  <input
                    type="text"
                    value={repoName}
                    onChange={(e) => setRepoName(e.target.value)}
                    placeholder="my-project"
                    className="w-full px-4 py-2.5 text-sm bg-dark-bg/80 border border-dark-border focus:border-neon-purple rounded-xl text-white focus:outline-none transition-all"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] font-mono uppercase text-dark-muted font-semibold tracking-wider">Target Branch</label>
                  <input
                    type="text"
                    required
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    placeholder="main"
                    className="w-full px-4 py-2.5 text-sm bg-dark-bg/80 border border-dark-border focus:border-neon-purple rounded-xl text-white focus:outline-none transition-all"
                  />
                </div>
              </div>

              <div className="flex space-x-3 mt-6">
                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(false)}
                  className="flex-1 py-2 bg-dark-card hover:bg-dark-border text-xs rounded-xl border border-dark-border text-white transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={importing}
                  className="flex-1 py-2 bg-neon-purple hover:bg-purple-600 disabled:bg-dark-card border border-neon-purple/40 hover:border-purple-500 rounded-xl text-white font-medium text-xs transition-all shadow-glow-purple disabled:shadow-none flex items-center justify-center space-x-1.5"
                >
                  {importing ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <>
                      <Sparkles size={12} />
                      <span>Start Indexing</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
