import type { Category } from "@english-learning/shared";
import { apiFetch } from "@/lib/api";

export async function getCategories(token: string | null): Promise<Category[]> {
  const res = await apiFetch("/api/categories", token);
  return (await res.json()) as Category[];
}
