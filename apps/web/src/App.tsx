import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@clerk/react";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

export default function App() {
  const { getToken, isSignedIn } = useAuth();
  const { data, isLoading } = useQuery({
    queryKey: ["lessons"],
    queryFn: async () => {
      const token = await getToken();
      const res = await fetch(`${API}/api/lessons`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to load lessons");
      return res.json();
    },
    enabled: !!isSignedIn,
  });

  if (!isSignedIn) return <p>Please sign in.</p>;
  if (isLoading) return <p>Loading lessons…</p>;

  return (
    <main style={{ padding: 24 }}>
      <h1>Lessons</h1>
      <ul>
        {(data ?? []).map((l: { id: string; title: string; level: string }) => (
          <li key={l.id}>
            {l.title} — {l.level}
          </li>
        ))}
      </ul>
    </main>
  );
}
