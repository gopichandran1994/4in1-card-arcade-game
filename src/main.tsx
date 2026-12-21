import { initY8Ads } from './utils/y8Ads';
initY8Ads();
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected error occurred',
    };
  }

  handleHardReset = async () => {
    try {
      if ('caches' in window) {
        const names = await caches.keys();
        await Promise.all(names.map(name => caches.delete(name)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.unregister()));
      }
    } catch {
      // ignore
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6 text-center">
          <img
            src="/assets/aistudio/file_00000000590c820ba59c0c07964ac1d3_ec34bcc4.webp"
            alt="4 in 1 Card Mania"
            className="w-20 h-20 rounded-2xl border-2 border-amber-400 shadow-lg mb-4 object-cover"
          />
          <h1 className="font-comic text-2xl sm:text-3xl text-amber-400 tracking-wide mb-2">
            4-IN-1 HERO CARD ARCADE
          </h1>
          <p className="text-slate-300 text-sm max-w-md mb-6">
            A cached update conflicted with your browser session. Tap below to refresh the arena.
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm shadow cursor-pointer"
            >
              Continue Game
            </button>
            <button
              type="button"
              onClick={this.handleHardReset}
              className="px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm shadow-lg cursor-pointer"
            >
              Refresh &amp; Launch Game
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
