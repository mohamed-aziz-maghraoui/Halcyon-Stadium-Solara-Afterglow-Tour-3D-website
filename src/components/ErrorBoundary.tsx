import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let display = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; path?: string };
      if (parsed && typeof parsed.error === 'string') {
        display = parsed.error;
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, message: display };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application error boundary caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full bg-[#07080d] text-stone-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-white/[0.1] bg-[#0d1018] p-6 text-center">
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#e8c67e]">
              Halcyon Stadium
            </p>
            <h1 className="font-serif text-3xl text-[#f5f1ea] mt-2">
              Something went wrong
            </h1>
            <p className="text-xs text-stone-400 mt-3 leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#e8c67e] text-stone-950 hover:bg-[#f2d699] transition-colors"
            >
              Reload app
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
