import { APP_NAME } from "@english-learning/shared";
import { useTranslation } from "react-i18next";

/**
 * Square logo mark: just the gradient tile with the open book, used when the
 * sidebar is collapsed into its icon rail.
 */
export function LogoMark({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 40 40"
      className={className}
      role="img"
      aria-label={t("logo.ariaLabel", { name: APP_NAME })}
    >
      <defs>
        <linearGradient id="logo-mark-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2563eb" />
          <stop offset="100%" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
      <rect
        x="0"
        y="0"
        width="40"
        height="40"
        rx="10"
        fill="url(#logo-mark-g)"
      />
      <path
        d="M20 14.8C17.9 12.6 14.4 11.4 10.8 11.9v15c3.6-.5 7.1.7 9.2 2.9 2.1-2.2 5.6-3.4 9.2-2.9v-15c-3.6-.5-7.1.7-9.2 2.9Z"
        fill="#ffffff"
      />
      <path
        d="M20 14.8v15"
        fill="none"
        stroke="url(#logo-mark-g)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M13.8 16.8c1.4-.2 2.8.1 4 .7M13.8 20.6c1.4-.2 2.8.1 4 .7M22.2 17.5c1.2-.6 2.6-.9 4-.7M22.2 21.3c1.2-.6 2.6-.9 4-.7"
        fill="none"
        stroke="url(#logo-mark-g)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Horizontal logo lockup: the favicon artwork (gradient tile + open book)
 * followed by the app name. The name uses `currentColor` so it inherits the
 * page foreground (adapts to dark theme).
 */
export function Logo({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 200 40"
      className={className}
      role="img"
      aria-label={t("logo.ariaLabel", { name: APP_NAME })}
    >
      <defs>
        <linearGradient id="logo-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2563eb" />
          <stop offset="100%" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="40" height="40" rx="10" fill="url(#logo-g)" />
      <path
        d="M20 14.8C17.9 12.6 14.4 11.4 10.8 11.9v15c3.6-.5 7.1.7 9.2 2.9 2.1-2.2 5.6-3.4 9.2-2.9v-15c-3.6-.5-7.1.7-9.2 2.9Z"
        fill="#ffffff"
      />
      <path
        d="M20 14.8v15"
        fill="none"
        stroke="url(#logo-g)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M13.8 16.8c1.4-.2 2.8.1 4 .7M13.8 20.6c1.4-.2 2.8.1 4 .7M22.2 17.5c1.2-.6 2.6-.9 4-.7M22.2 21.3c1.2-.6 2.6-.9 4-.7"
        fill="none"
        stroke="url(#logo-g)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <text
        x="50"
        y="27"
        fontFamily="system-ui, -apple-system, sans-serif"
        fontSize="18"
        fontWeight="600"
        fill="currentColor"
      >
        {APP_NAME}
      </text>
    </svg>
  );
}
