import { dark } from "@clerk/ui/themes";
import { Link } from "react-router-dom";
import { useTheme } from "@/components/layout/ThemeProvider";

/**
 * Clerk appearance that follows the app theme (light/dark). Merges the dark
 * base theme with the hidden-footer element override.
 */
export function useClerkAppearance() {
  const { theme } = useTheme();
  return {
    theme: theme === "dark" ? dark : undefined,
    elements: { footerAction: { display: "none" } },
  };
}

export function AuthSwitcher({ to, label }: { to: string; label: string }) {
  return (
    <p className="mt-5 text-center text-base">
      <Link
        to={to}
        className="font-medium text-primary underline-offset-4 hover:underline"
      >
        {label}
      </Link>
    </p>
  );
}
