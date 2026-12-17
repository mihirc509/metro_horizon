import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Metro Horizon ErrorBoundary caught error:', error, info.componentStack);
  }

  private handleReload = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#090c12] text-[#f8fafc]"
        >
          <div className="w-full max-w-md rounded-2xl p-6 atelier-surface border border-amber-500/30 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6 text-[#fbbf24]" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-xl font-extrabold text-[#f8fafc]">
                Simulation Interrupted
              </h2>
              <p className="text-xs text-[#94a3b8] leading-relaxed">
                The 3D graphics context encountered an issue. Reload to restore your session and
                saved garage progress.
              </p>
              {this.state.errorMessage && (
                <div className="mt-2 px-3 py-1.5 rounded-lg bg-black/40 border border-white/10 font-mono-tech text-[11px] text-[#fca5a5] break-words">
                  {this.state.errorMessage}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full py-2.5 px-4 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] text-[#090c12] font-display font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Game
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
