import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Mail, User, ShieldAlert, Cpu, Sparkles } from 'lucide-react';
import { authAPI } from '../services/api';

export const Login: React.FC = () => {
  const [isLogin, setIsLogin] = useState<boolean>(true);
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [fullName, setFullName] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);

  const navigate = useNavigate();

  // If already authenticated, redirect to dashboard
  useEffect(() => {
    if (authAPI.isAuthenticated()) {
      navigate('/dashboard');
    }
  }, [navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (isLogin) {
        await authAPI.login(email, password);
      } else {
        await authAPI.register(email, password, fullName);
        // Automatically login after register
        await authAPI.login(email, password);
      }
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Authentication failed. Please verify credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-dark-bg flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background glow graphics */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-neon-purple/10 rounded-full filter blur-[100px] animate-pulse"></div>
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-neon-teal/10 rounded-full filter blur-[100px] animate-pulse [animation-delay:1.5s]"></div>

      {/* Main Container */}
      <div className="w-full max-w-md glass-glowing-purple rounded-2xl p-8 relative z-10">
        
        {/* App Title Logo */}
        <div className="flex flex-col items-center mb-8 space-y-2">
          <div className="h-12 w-12 rounded-2xl bg-neon-purple/15 border border-neon-purple/40 flex items-center justify-center text-neon-purple shadow-glow-purple">
            <Cpu size={24} />
          </div>
          <h1 className="text-2xl font-bold font-sans tracking-wide text-white flex items-center space-x-1.5">
            <span>IntelliCode</span>
            <span className="text-neon-teal">AI</span>
          </h1>
          <p className="text-xs text-dark-muted font-mono">AST Codebase Intelligence Platform</p>
        </div>

        {/* Error notification */}
        {error && (
          <div className="mb-6 p-3 rounded-lg bg-neon-pink/15 border border-neon-pink/40 text-xs text-neon-pink flex items-center space-x-2 animate-bounce">
            <ShieldAlert size={14} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Auth form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {!isLogin && (
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase text-dark-muted font-semibold tracking-wider">Full Name</label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-dark-muted">
                  <User size={16} />
                </span>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="John Doe"
                  className="w-full pl-10 pr-4 py-2.5 text-sm bg-dark-bg/60 border border-dark-border focus:border-neon-purple rounded-xl text-white focus:outline-none transition-all"
                />
              </div>
            </div>
          )}

          <div className="space-y-1">
            <label className="text-[10px] font-mono uppercase text-dark-muted font-semibold tracking-wider">Email Address</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-dark-muted">
                <Mail size={16} />
              </span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="developer@intellicode.ai"
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-dark-bg/60 border border-dark-border focus:border-neon-purple rounded-xl text-white focus:outline-none transition-all"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-mono uppercase text-dark-muted font-semibold tracking-wider">Password</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-dark-muted">
                <Lock size={16} />
              </span>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-dark-bg/60 border border-dark-border focus:border-neon-purple rounded-xl text-white focus:outline-none transition-all"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-6 py-2.5 bg-neon-purple hover:bg-purple-600 border border-neon-purple/40 hover:border-purple-500 rounded-xl text-white font-medium text-sm transition-all shadow-glow-purple active:scale-95 disabled:opacity-50 disabled:scale-100 flex items-center justify-center space-x-2"
          >
            {loading ? (
              <span className="h-4 w-4 rounded-full border-2 border-white/20 border-t-white animate-spin"></span>
            ) : (
              <>
                <Sparkles size={14} />
                <span>{isLogin ? 'Initialize Session' : 'Create Platform Account'}</span>
              </>
            )}
          </button>
        </form>

        {/* Tab Toggle */}
        <div className="mt-8 text-center text-xs">
          <span className="text-dark-muted">
            {isLogin ? "First time logging in? " : "Already registered? "}
          </span>
          <button
            onClick={() => {
              setIsLogin(!isLogin);
              setError('');
            }}
            className="text-neon-teal font-semibold hover:underline bg-transparent border-none cursor-pointer"
          >
            {isLogin ? 'Sign up here' : 'Sign in here'}
          </button>
        </div>

      </div>
    </div>
  );
};
