import React from 'react';
import { AlertTriangle, RotateCcw, RefreshCw, ChevronDown } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallbackTitle?: string;
  compact?: boolean;
  onRetry?: () => void;
  onResetWorkspace?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  showDetails: boolean;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      showDetails: false,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  handleRetry = () => {
    this.props.onRetry?.();
    this.setState({ hasError: false, errorMessage: '', showDetails: false });
  };

  override render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { fallbackTitle = 'Something went wrong', compact = false, onResetWorkspace } =
      this.props;

    return (
      <div
        role="alert"
        className={`bg-white rounded-[24px] border border-[#DC2626]/20 shadow-[0_2px_12px_rgba(220,38,38,0.06)] flex flex-col justify-between ${
          compact ? 'p-5 h-full' : 'p-7 max-w-xl mx-auto my-8'
        }`}
      >
        <div>
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-full bg-[#FEF2F2] border border-[#DC2626]/15 flex items-center justify-center text-[#DC2626] shrink-0">
              <AlertTriangle className="w-5 h-5 stroke-[1.8]" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-[15.5px] font-semibold text-[#171717]">
                {fallbackTitle}
              </h3>
              <p className="text-[13px] text-[#5E5E5E] mt-1 leading-relaxed">
                This section encountered an unexpected issue. Your saved school oversight records and approval logs remain intact.
              </p>
            </div>
          </div>

          {this.state.errorMessage && (
            <div className="mt-4">
              <button
                type="button"
                onClick={() =>
                  this.setState((prev) => ({ showDetails: !prev.showDetails }))
                }
                className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#666666] hover:text-[#171717] cursor-pointer"
              >
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    this.state.showDetails ? 'rotate-180' : ''
                  }`}
                />
                <span>{this.state.showDetails ? 'Hide error details' : 'View error details'}</span>
              </button>
              {this.state.showDetails && (
                <pre className="mt-2 p-3 rounded-xl bg-[#F7F7F7] border border-black/[0.06] text-[11.5px] font-mono text-[#DC2626] overflow-x-auto whitespace-pre-wrap">
                  {this.state.errorMessage}
                </pre>
              )}
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={this.handleRetry}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#191919] hover:bg-[#2C2C2C] text-white text-[12.5px] font-medium transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry Section</span>
          </button>

          {onResetWorkspace && (
            <button
              type="button"
              onClick={() => {
                onResetWorkspace();
                this.handleRetry();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#DC2626] text-[12.5px] font-medium transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Workspace</span>
            </button>
          )}
        </div>
      </div>
    );
  }
}
