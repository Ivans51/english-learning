import {
  type Category,
  categoriesResponseSchema,
} from "@english-learning/shared";
import { apiJson } from "@/lib/api";

export async function getCategories(token: string | null): Promise<Category[]> {
  return apiJson("/api/categories", token, categoriesResponseSchema);
}
