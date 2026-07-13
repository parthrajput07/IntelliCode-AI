import React, { useState, useEffect } from 'react';
import Editor from '@monaco-editor/react';
import { Sparkles, FileText, ShieldAlert, RefreshCw } from 'lucide-react';
import { reviewAPI, docsAPI } from '../services/api';

interface MonacoCodeViewerProps {
  repoId: number;
  filePath: string;
  codeContent: string;
}

export const MonacoCodeViewer: React.FC<MonacoCodeViewerProps> = ({ repoId, filePath, codeContent }) => {
  const [activeTab, setActiveTab] = useState<'code' | 'review' | 'explain'>('code');
  const [reviewReport, setReviewReport] = useState<string>('');
  const [explanation, setExplanation] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);

  // Determine language extension
  const getLanguage = (path: string) => {
    const ext = path.split('.').pop()?.toLowerCase();
    if (!ext) return 'plaintext';
    const langMap: Record<string, string> = {
      py: 'python',
      js: 'javascript',
      jsx: 'javascript',
      ts: 'typescript',
      tsx: 'typescript',
      html: 'html',
      css: 'css',
      json: 'json',
      go: 'go',
      rs: 'rust',
      java: 'java',
      cs: 'csharp',
      cpp: 'cpp',
      cc: 'cpp',
      h: 'cpp',
      md: 'markdown',
      yml: 'yaml',
      yaml: 'yaml',
      sh: 'shell',
      bat: 'bat'
    };
    return langMap[ext] || 'plaintext';
  };

  useEffect(() => {
    // Reset tabs and contents when file changes
    setActiveTab('code');
    setReviewReport('');
    setExplanation('');
  }, [filePath]);

  const loadCodeReview = async (force: boolean = false) => {
    if (reviewReport && !force) return;
    setLoading(true);
    try {
      const data = await reviewAPI.analyze(repoId, filePath, force);
      setReviewReport(data.report_content);
    } catch (err) {
      setReviewReport('### Failed to load code review.\nMake sure Ollama is running and Llama 3.2 is available.');
    } finally {
      setLoading(false);
    }
  };

  const loadExplanation = async (force: boolean = false) => {
    if (explanation && !force) return;
    setLoading(true);
    try {
      const data = await docsAPI.explain(repoId, filePath, force);
      setExplanation(data.doc_content);
    } catch (err) {
      setExplanation('### Failed to load code explanation.\nMake sure Ollama is running.');
    } finally {
      setLoading(false);
    }
  };

  const handleTabChange = (tab: 'code' | 'review' | 'explain') => {
    setActiveTab(tab);
    if (tab === 'review') {
      loadCodeReview();
    } else if (tab === 'explain') {
      loadExplanation();
    }
  };

  // Basic markdown parser function to render review & explanation formatting nicely
  const renderMarkdown = (text: string) => {
    if (!text) return <p className="text-dark-muted">No feedback generated yet.</p>;
    
    // Very simple line-by-line renderer for safety (bolding, headers, lists)
    return (
      <div className="space-y-3 text-sm leading-relaxed text-gray-200">
        {text.split('\n').map((line, idx) => {
          if (line.startsWith('# ')) {
            return <h1 key={idx} className="text-xl font-bold border-b border-dark-border pb-1 mt-6 text-neon-purple">{line.substring(2)}</h1>;
          }
          if (line.startsWith('## ')) {
            return <h2 key={idx} className="text-lg font-semibold mt-4 text-neon-teal">{line.substring(3)}</h2>;
          }
          if (line.startsWith('### ')) {
            return <h3 key={idx} className="text-md font-semibold mt-3 text-neon-pink">{line.substring(4)}</h3>;
          }
          if (line.startsWith('- ') || line.startsWith('* ')) {
            // Check for bold terms in list item
            const content = line.substring(2);
            return (
              <li key={idx} className="ml-4 list-disc pl-1">
                {renderBoldText(content)}
              </li>
            );
          }
          if (line.startsWith('```')) {
            // Skip code block fences for simplicity in list view or style them
            return null;
          }
          return <p key={idx}>{renderBoldText(line)}</p>;
        })}
      </div>
    );
  };

  const renderBoldText = (text: string) => {
    const parts = text.split('**');
    return parts.map((part, i) => (i % 2 === 1 ? <strong key={i} className="text-white font-semibold">{part}</strong> : part));
  };

  return (
    <div className="flex flex-col h-full glass rounded-xl overflow-hidden animate-pulse-teal">
      {/* File Viewer Header */}
      <div className="flex flex-wrap items-center justify-between px-4 py-2 border-b border-dark-border bg-dark-card/50">
        <div className="flex items-center space-x-2">
          <FileText size={16} className="text-neon-teal" />
          <span className="text-sm font-mono text-gray-300 font-medium truncate max-w-md">{filePath}</span>
        </div>
        
        {/* Navigation Tabs */}
        <div className="flex space-x-1 bg-dark-bg/80 p-1 rounded-lg border border-dark-border">
          <button
            onClick={() => handleTabChange('code')}
            className={`px-3 py-1 text-xs rounded-md transition-all font-medium ${activeTab === 'code' ? 'bg-neon-teal text-dark-bg font-semibold shadow-glow-teal' : 'text-dark-muted hover:text-white'}`}
          >
            Source Code
          </button>
          <button
            onClick={() => handleTabChange('review')}
            className={`flex items-center space-x-1 px-3 py-1 text-xs rounded-md transition-all font-medium ${activeTab === 'review' ? 'bg-neon-purple text-white font-semibold shadow-glow-purple' : 'text-dark-muted hover:text-white'}`}
          >
            <ShieldAlert size={12} />
            <span>AI Review</span>
          </button>
          <button
            onClick={() => handleTabChange('explain')}
            className={`flex items-center space-x-1 px-3 py-1 text-xs rounded-md transition-all font-medium ${activeTab === 'explain' ? 'bg-neon-pink text-white font-semibold' : 'text-dark-muted hover:text-white'}`}
          >
            <Sparkles size={12} />
            <span>AI Explain</span>
          </button>
        </div>
      </div>

      {/* Main Tab Panels */}
      <div className="flex-1 min-h-0 relative">
        {activeTab === 'code' && (
          <div className="absolute inset-0">
            <Editor
              height="100%"
              theme="vs-dark"
              language={getLanguage(filePath)}
              value={codeContent}
              options={{
                readOnly: true,
                fontSize: 14,
                fontFamily: 'Fira Code, monospace',
                minimap: { enabled: true },
                scrollBeyondLastLine: false,
                automaticLayout: true,
                padding: { top: 12, bottom: 12 }
              }}
              loading={<div className="flex items-center justify-center h-full text-dark-muted">Loading editor...</div>}
            />
          </div>
        )}

        {/* AI Panels (Review / Explanation) */}
        {(activeTab === 'review' || activeTab === 'explain') && (
          <div className="absolute inset-0 overflow-y-auto p-6 bg-dark-bg/95">
            {loading ? (
              <div className="flex flex-col items-center justify-center h-full space-y-3">
                <RefreshCw size={36} className="text-neon-purple animate-spin" />
                <span className="text-sm text-dark-muted font-medium">Llama 3.2 is analyzing your file...</span>
              </div>
            ) : (
              <div className="max-w-4xl mx-auto">
                <div className="flex justify-between items-center mb-6 border-b border-dark-border pb-3">
                  <h2 className="text-lg font-bold flex items-center space-x-2 text-white">
                    {activeTab === 'review' ? (
                      <>
                        <ShieldAlert className="text-neon-purple" size={20} />
                        <span>Static Code Review Report</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="text-neon-pink" size={20} />
                        <span>AI Code Documentation</span>
                      </>
                    )}
                  </h2>
                  <button
                    onClick={() => activeTab === 'review' ? loadCodeReview(true) : loadExplanation(true)}
                    className="flex items-center space-x-1 px-3 py-1 bg-dark-card hover:bg-dark-border text-xs rounded border border-dark-border text-neon-teal font-mono transition-all"
                  >
                    <RefreshCw size={12} />
                    <span>Recalculate</span>
                  </button>
                </div>
                {activeTab === 'review' ? renderMarkdown(reviewReport) : renderMarkdown(explanation)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
