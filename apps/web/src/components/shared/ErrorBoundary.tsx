import * as Sentry from "@sentry/react";
import React from "react";
import { type WithTranslation, withTranslation } from "react-i18next";

interface Props extends WithTranslation {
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
class ErrorBoundaryClass extends React.Component<Props, State> {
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
    const { t } = this.props;
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="text-base text-muted-foreground">
            {t("errors.somethingWentWrong")}
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            className="min-h-12 rounded-lg border border-border bg-card px-6 text-base font-medium text-foreground hover:bg-accent"
          >
            {t("errors.reload")}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export const ErrorBoundary = withTranslation()(ErrorBoundaryClass);

export default ErrorBoundary;
