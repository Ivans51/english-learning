import * as Sentry from "@sentry/react";
import React from "react";

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
}

/**
 * Minimal error boundary: a crashed screen shows a friendly message and a
 * reload button instead of a frozen white page. Reports to Sentry when a DSN
 * is configured.
 */
export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    const dsn = import.meta.env.VITE_SENTRY_DSN;
    if (dsn) {
      Sentry.captureException(error, {
        extra: { componentStack: info.componentStack },
      });
    }
    // Keep a local trace for dev without Sentry.
    console.error("ErrorBoundary caught:", error, info);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 text-center">
          <p className="text-muted-foreground">Something went wrong</p>
          <button
            type="button"
            onClick={this.handleReload}
            className="rounded-md border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:bg-accent"
          >
            Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
