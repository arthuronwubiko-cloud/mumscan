import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';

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
    return {
      hasError: true,
      message: error?.message || 'Something went wrong while displaying this screen.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('MumScan screen error:', error, info);
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <section className="panel-card" role="alert">
          <div className="safety-banner is-caution" style={{ marginTop: 0 }}>
            <div className="safety-header">
              <ShieldAlert size={20} />
              <span>This screen ran into an unexpected error</span>
            </div>
            <p style={{ margin: '8px 0 0' }}>{this.state.message}</p>
          </div>
          <div className="btn-row">
            <button type="button" className="btn btn-primary" onClick={this.handleReset}>
              <RefreshCw size={18} />
              Reload Screen
            </button>
          </div>
        </section>
      );
    }

    return this.props.children;
  }
}
