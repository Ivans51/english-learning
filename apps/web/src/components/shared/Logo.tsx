import { APP_NAME } from "@english-learning/shared";
import { useTranslation } from "react-i18next";

/** Inline SVG logo so its text color inherits the page foreground (adapts to dark theme). */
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
      <text
        x="20"
        y="27"
        fontFamily="system-ui, -apple-system, sans-serif"
        fontSize="20"
        fontWeight="700"
        fill="#ffffff"
        textAnchor="middle"
      >
        EL
      </text>
      <text
        x="50"
        y="27"
        fontFamily="system-ui, -apple-system, sans-serif"
        fontSize="18"
        fontWeight="600"
        fill="currentColor"
      >
        English Learning
      </text>
    </svg>
  );
}
