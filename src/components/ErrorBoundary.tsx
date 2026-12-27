import React from 'react';
import {AlertTriangle, RefreshCw} from 'lucide-react';

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<{children: React.ReactNode}, State> {
  state: State = {hasError: false};

  static getDerivedStateFromError(): State {
    return {hasError: true};
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('UI ErrorBoundary caught:', error.message, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6 text-[#0F172A] dark:bg-[#090D16] dark:text-[#F1F5F9]">
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 text-center shadow-sm dark:border-[#1E293B] dark:bg-[#121826]">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#DC2626] dark:bg-[#EF4444]/15 dark:text-[#EF4444]">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h1 className="mt-4 font-display text-lg font-bold">Something went wrong</h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
              An unexpected display issue occurred. Your saved workspace, emails, and preferences are
              safe.
            </p>
            <div className="mt-5 flex justify-center gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reload app
              </button>
              <button
                type="button"
                onClick={() => this.setState({hasError: false})}
                className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-[#E2E8F0] px-4 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] dark:border-[#1E293B] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]"
              >
                Try again
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
