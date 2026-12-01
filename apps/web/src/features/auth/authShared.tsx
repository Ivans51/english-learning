import { Link } from "react-router-dom";

/** Hide Clerk's own footer action so we can render our in-app sign in/sign up links. */
export const hiddenFooter = { elements: { footerAction: { display: "none" } } };

export function AuthSwitcher({ to, label }: { to: string; label: string }) {
  return (
    <p className="mt-4 text-center">
      <Link to={to} className="text-primary underline-offset-4 hover:underline">
        {label}
      </Link>
    </p>
  );
}
