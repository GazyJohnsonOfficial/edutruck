import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class PortalErrorBoundary extends React.Component<
  { portalName: string; children: React.ReactNode; onSignOut?: () => void },
  State
> {
  constructor(props: { portalName: string; children: React.ReactNode; onSignOut?: () => void }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected interface error occurred.' };
  }

  override render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen w-full bg-slate-50 flex items-center justify-center p-6">
        <div
          role="alert"
          className="max-w-md w-full bg-white rounded-2xl border border-rose-200 shadow-lg p-6 text-center space-y-3.5"
        >
          <span className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200 inline-flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </span>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-950">
              {this.props.portalName} Encountered an Error
            </h2>
            <p className="text-xs text-slate-600 break-words">{this.state.message}</p>
          </div>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-950 text-white text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Try Again</span>
            </button>
            {this.props.onSignOut && (
              <button
                type="button"
                onClick={this.props.onSignOut}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
              >
                Sign Out
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
