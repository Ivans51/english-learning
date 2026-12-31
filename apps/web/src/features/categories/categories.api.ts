import type { Category } from "@english-learning/shared";
import { apiJson } from "@/lib/api";

export async function getCategories(token: string | null): Promise<Category[]> {
  return apiJson<Category[]>("/api/categories", token);
}
