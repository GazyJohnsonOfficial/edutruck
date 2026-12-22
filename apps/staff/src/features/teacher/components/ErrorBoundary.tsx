import React from 'react';
import { AlertTriangle, RotateCcw, Home, ChevronDown, ChevronUp } from 'lucide-react';
import { formatAppError } from '../utils/portalLogic';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  variant?: 'app' | 'section';
  resetKey?: string;
  sectionName?: string;
  onReturnHome?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  showDetails: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      showDetails: false,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  override componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null, showDetails: false });
    }
  }

  override componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('[EduTrack Teacher ErrorBoundary]', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null, showDetails: false });
  };

  override render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { variant = 'section', sectionName, onReturnHome } = this.props;
    const friendlyMessage = formatAppError(
      this.state.error,
      'This view ran into an unexpected display issue. Your saved marks and drafts remain safe.',
    );

    const card = (
      <div
        role="alert"
        className="bg-white rounded-[24px] p-6 sm:p-8 shadow-[0_1px_2px_rgba(0,0,0,0.04)] border border-rose-100 max-w-xl w-full mx-auto space-y-5"
      >
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-[16px] bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-1">
            <h2 className="text-[18px] font-semibold text-neutral-950 tracking-[-0.015em]">
              {sectionName ? `Unable to load ${sectionName}` : 'Something went wrong'}
            </h2>
            <p className="text-[13px] text-neutral-600 leading-relaxed">{friendlyMessage}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={this.handleReset}
            className="px-4 py-2.5 rounded-full bg-black hover:bg-neutral-800 text-white text-[12.5px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Try Again</span>
          </button>

          {onReturnHome ? (
            <button
              type="button"
              onClick={() => {
                this.handleReset();
                onReturnHome();
              }}
              className="px-4 py-2.5 rounded-full bg-[#f5f6f7] hover:bg-neutral-200/70 text-neutral-900 text-[12.5px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Return to Dashboard</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2.5 rounded-full bg-[#f5f6f7] hover:bg-neutral-200/70 text-neutral-900 text-[12.5px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reload Portal</span>
            </button>
          )}
        </div>

        {this.state.error && (
          <div className="pt-2 border-t border-neutral-100">
            <button
              type="button"
              onClick={() => this.setState((s) => ({ showDetails: !s.showDetails }))}
              className="text-[12px] font-medium text-neutral-500 hover:text-neutral-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>
                {this.state.showDetails ? 'Hide technical details' : 'View technical details'}
              </span>
              {this.state.showDetails ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {this.state.showDetails && (
              <pre className="mt-2.5 p-3 rounded-2xl bg-[#f5f6f7] text-[11px] text-neutral-700 font-mono overflow-x-auto whitespace-pre-wrap break-words">
                {this.state.error.message || String(this.state.error)}
              </pre>
            )}
          </div>
        )}
      </div>
    );

    if (variant === 'app') {
      return (
        <div className="min-h-screen bg-[#f5f6f7] flex items-center justify-center p-4 font-['Plus_Jakarta_Sans',sans-serif]">
          {card}
        </div>
      );
    }

    return <div className="py-8">{card}</div>;
  }
}
