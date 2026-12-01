import { ClerkProvider } from "@clerk/react";
import * as Sentry from "@sentry/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Analytics } from "@vercel/analytics/react";
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, useNavigate } from "react-router-dom";
import { ThemeProvider } from "@/components/layout/ThemeProvider";
import App from "./App";
import "./index.css";

const queryClient = new QueryClient();

const sentryDsn = import.meta.env.VITE_SENTRY_DSN;
if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    environment:
      import.meta.env.VITE_SENTRY_ENVIRONMENT ??
      (import.meta.env.PROD ? "production" : "development"),
    tracesSampleRate: 0,
  });
}

function Providers({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();

  return (
    <ClerkProvider
      publishableKey={import.meta.env.VITE_CLERK_PUBLISHABLE_KEY}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      routerPush={(to) => navigate(to)}
      routerReplace={(to) => navigate(to, { replace: true })}
    >
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </ClerkProvider>
  );
}

// biome-ignore lint/style/noNonNullAssertion: root element is guaranteed by index.html
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Providers>
        <ThemeProvider>
          <Sentry.ErrorBoundary
            fallback={
              <div className="flex min-h-screen items-center justify-center text-muted-foreground">
                Something went wrong. The error has been reported.
              </div>
            }
          >
            <App />
          </Sentry.ErrorBoundary>
          <Analytics />
        </ThemeProvider>
      </Providers>
    </BrowserRouter>
  </React.StrictMode>,
);
