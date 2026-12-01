import { Link } from "react-router-dom";

/** Hide Clerk's own footer action so we can render our in-app sign in/sign up links. */
export const hiddenFooter = { elements: { footerAction: { display: "none" } } };

export function AuthSwitcher({ to, label }: { to: string; label: string }) {
  return (
    <p style={{ marginTop: 16, textAlign: "center" }}>
      <Link to={to} style={{ color: "#2563eb" }}>
        {label}
      </Link>
    </p>
  );
}
