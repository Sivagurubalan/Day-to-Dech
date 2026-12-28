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
        <div className="flex min-h-screen items-center justify-center bg-[#F4F4F5] p-6 text-[#09090B] dark:bg-[#09090B] dark:text-[#E4E4E7]">
          <div className="w-full max-w-md rounded-2xl border border-[#E4E4E7] bg-[#FFFFFF] p-6 text-center shadow-sm dark:border-[#222228] dark:bg-[#0E0E11]">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#DC2626] dark:bg-[#EF4444]/15 dark:text-[#EF4444]">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h1 className="mt-4 font-display text-lg font-bold">Something went wrong</h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
              An unexpected display issue occurred. Your saved workspace, emails, and preferences are
              safe.
            </p>
            <div className="mt-5 flex justify-center gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#09090B] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#27272A] dark:bg-white dark:text-[#09090B] dark:hover:bg-[#E4E4E7]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reload app
              </button>
              <button
                type="button"
                onClick={() => this.setState({hasError: false})}
                className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-[#E4E4E7] px-4 text-xs font-semibold text-[#09090B] transition-colors hover:bg-[#E4E4E7] dark:border-[#222228] dark:text-[#E4E4E7] dark:hover:bg-[#222228]"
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
