import React, { useState, useEffect, useRef } from 'react';
import { Send, Sparkles, User, Cpu, Terminal, Copy } from 'lucide-react';
import { chatAPI } from '../services/api';

interface Message {
  id: number;
  sender: 'user' | 'ai';
  content: string;
  timestamp: string;
}

interface ChatWindowProps {
  repoId: number;
  repoName: string;
}

export const ChatWindow: React.FC<ChatWindowProps> = ({ repoId, repoName }) => {
  const [session, setSession] = useState<any>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState<string>('');
  const [sending, setSending] = useState<boolean>(false);
  
  const chatBottomRef = useRef<HTMLDivElement>(null);

  const suggestions = [
    "Explain this repository's architecture",
    "Where is the main entry point defined?",
    "Check this repository for security bugs",
    "How does authentication work in this codebase?"
  ];

  // Initialize or load chat session for this repository
  useEffect(() => {
    const initializeChat = async () => {
      try {
        // List existing sessions
        const sessions = await chatAPI.listSessions();
        const existingSession = sessions.find((s: any) => s.repository_id === repoId);
        
        if (existingSession) {
          // Load messages for existing session
          const sessionDetails = await chatAPI.getSession(existingSession.id);
          setSession(sessionDetails);
          setMessages(sessionDetails.messages || []);
        } else {
          // Create new session
          const newSession = await chatAPI.createSession(repoId);
          setSession(newSession);
          setMessages([]);
        }
      } catch (err) {
        console.error("Failed to load chat session:", err);
      }
    };

    if (repoId) {
      initializeChat();
    }
  }, [repoId]);

  // Scroll chat window to bottom
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleSendMessage = async (text: string) => {
    if (!text.trim() || sending || !session) return;

    // Add user message locally first
    const tempUserMsg: Message = {
      id: Date.now(),
      sender: 'user',
      content: text,
      timestamp: new Date().toISOString()
    };
    
    setMessages(prev => [...prev, tempUserMsg]);
    setInputValue('');
    setSending(true);

    try {
      const response = await chatAPI.sendMessage(session.id, text);
      const tempAiMsg: Message = {
        id: response.id,
        sender: 'ai',
        content: response.content,
        timestamp: response.timestamp
      };
      setMessages(prev => [...prev, tempAiMsg]);
    } catch (err) {
      const errorMsg: Message = {
        id: Date.now() + 1,
        sender: 'ai',
        content: 'Error: Could not retrieve response from Ollama. Make sure the Llama 3.2 model is active and running.',
        timestamp: new Date().toISOString()
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setSending(false);
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
  };

  // Simple Markdown Code Block formatter for AI answers
  const formatMessageContent = (text: string) => {
    const codeBlockRegex = /```(\w*)\n([\s\S]*?)```/g;
    const parts = [];
    let lastIndex = 0;
    let match;

    while ((match = codeBlockRegex.exec(text)) !== null) {
      const matchIndex = match.index;
      // Add text before code block
      if (matchIndex > lastIndex) {
        parts.push({
          type: 'text',
          content: text.substring(lastIndex, matchIndex)
        });
      }

      // Add code block
      parts.push({
        type: 'code',
        language: match[1] || 'code',
        content: match[2].trim()
      });

      lastIndex = codeBlockRegex.lastIndex;
    }

    // Add trailing text
    if (lastIndex < text.length) {
      parts.push({
        type: 'text',
        content: text.substring(lastIndex)
      });
    }

    if (parts.length === 0) {
      return <p className="whitespace-pre-wrap text-sm leading-relaxed">{text}</p>;
    }

    return (
      <div className="space-y-3">
        {parts.map((part, idx) => {
          if (part.type === 'code') {
            return (
              <div key={idx} className="relative rounded-lg border border-dark-border bg-dark-bg overflow-hidden my-2 font-mono text-xs max-w-full">
                <div className="flex justify-between items-center px-4 py-1.5 bg-dark-card border-b border-dark-border text-dark-muted">
                  <span className="flex items-center space-x-1.5 text-[10px] uppercase font-bold text-neon-teal">
                    <Terminal size={10} />
                    <span>{part.language}</span>
                  </span>
                  <button
                    onClick={() => handleCopyCode(part.content)}
                    className="hover:text-white transition-all p-1 rounded"
                    title="Copy code"
                  >
                    <Copy size={12} />
                  </button>
                </div>
                <pre className="p-4 overflow-x-auto text-gray-200">
                  <code>{part.content}</code>
                </pre>
              </div>
            );
          } else {
            return <p key={idx} className="whitespace-pre-wrap text-sm leading-relaxed">{part.content}</p>;
          }
        })}
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full glass rounded-xl overflow-hidden border border-dark-border animate-pulse-purple">
      {/* Chat Title */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-dark-border bg-dark-card/50">
        <div className="flex items-center space-x-2">
          <Sparkles size={16} className="text-neon-purple" />
          <span className="text-sm font-semibold text-white">Chat with {repoName}</span>
        </div>
        <div className="flex items-center space-x-1">
          <span className="h-2 w-2 rounded-full bg-neon-green animate-ping"></span>
          <span className="text-[10px] font-mono text-neon-green font-semibold">Llama 3.2 Local RAG</span>
        </div>
      </div>

      {/* Message List */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 bg-dark-bg/40">
        {messages.length === 0 && !sending ? (
          <div className="flex flex-col h-full justify-center items-center px-4 text-center space-y-6">
            <Cpu size={40} className="text-neon-purple/60" />
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-white">Chat with your source code</h3>
              <p className="text-xs text-dark-muted max-w-xs">
                Ask questions about directories, dependencies, classes, and logic. Llama 3.2 will search the indexes and provide detailed replies.
              </p>
            </div>
            
            {/* Quick Suggestions */}
            <div className="grid grid-cols-1 gap-2 w-full max-w-sm">
              {suggestions.map((suggestion, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSendMessage(suggestion)}
                  className="px-3 py-2 text-left text-xs bg-dark-card hover:bg-dark-border rounded-lg border border-dark-border text-gray-300 hover:text-white transition-all truncate"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex space-x-3 max-w-[85%] ${msg.sender === 'user' ? 'ml-auto flex-row-reverse space-x-reverse' : ''}`}
              >
                {/* Avatar */}
                <div className={`flex items-center justify-center h-8 w-8 rounded-full border shrink-0 ${msg.sender === 'user' ? 'border-neon-teal/50 bg-neon-teal/10 text-neon-teal' : 'border-neon-purple/50 bg-neon-purple/10 text-neon-purple'}`}>
                  {msg.sender === 'user' ? <User size={14} /> : <Cpu size={14} />}
                </div>

                {/* Message bubble */}
                <div className={`p-3.5 rounded-2xl text-white ${msg.sender === 'user' ? 'bg-dark-card border border-neon-teal/20 rounded-tr-none' : 'bg-dark-card/65 border border-dark-border rounded-tl-none shadow-sm'}`}>
                  {formatMessageContent(msg.content)}
                </div>
              </div>
            ))}
            
            {sending && (
              <div className="flex space-x-3 max-w-[80%]">
                <div className="flex items-center justify-center h-8 w-8 rounded-full border border-neon-purple/50 bg-neon-purple/10 text-neon-purple shrink-0">
                  <Cpu size={14} />
                </div>
                <div className="p-3.5 rounded-2xl bg-dark-card/50 border border-dark-border rounded-tl-none text-dark-muted text-xs font-mono flex items-center space-x-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-neon-purple animate-bounce"></span>
                  <span className="h-1.5 w-1.5 rounded-full bg-neon-purple animate-bounce [animation-delay:0.2s]"></span>
                  <span className="h-1.5 w-1.5 rounded-full bg-neon-purple animate-bounce [animation-delay:0.4s]"></span>
                  <span>Searching and indexing context...</span>
                </div>
              </div>
            )}
            <div ref={chatBottomRef} />
          </>
        )}
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSendMessage(inputValue);
        }}
        className="p-3 border-t border-dark-border bg-dark-card/30 flex space-x-2"
      >
        <input
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder={`Ask IntelliCode about ${repoName}...`}
          disabled={sending}
          className="flex-1 px-4 py-2 text-sm bg-dark-bg border border-dark-border focus:border-neon-purple rounded-xl text-white focus:outline-none placeholder-dark-muted font-sans transition-all disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!inputValue.trim() || sending}
          className="p-2 bg-neon-purple hover:bg-purple-600 disabled:bg-dark-card border border-neon-purple/40 hover:border-purple-500 disabled:border-dark-border text-white rounded-xl transition-all shadow-glow-purple disabled:shadow-none flex items-center justify-center"
        >
          <Send size={16} />
        </button>
      </form>
    </div>
  );
};
