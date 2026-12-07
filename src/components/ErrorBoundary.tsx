import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Une erreur inattendue est survenue.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary intercepté :', error, info.componentStack);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8F7FA] flex items-center justify-center p-6">
          <div className="w-full max-w-lg rounded-xl border border-[#E6E3EE] bg-white p-8">
            <div className="flex items-center gap-3 text-[#DC2626]">
              <AlertTriangle className="h-6 w-6 shrink-0" />
              <h1 className="text-lg font-semibold text-[#111115]">
                Erreur applicative détectée
              </h1>
            </div>
            <p className="mt-3 text-sm text-[#5A5766] leading-relaxed">
              Une opération sécurisée ou un chargement de données a été interrompu. Aucun détail
              sensible n’a été contourné.
            </p>
            <div className="mt-4 rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-3 font-mono text-xs text-[#111115] break-all max-h-40 overflow-auto">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#6B35C4] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#5828A8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              Recharger l’application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
