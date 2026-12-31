import {
  type LearningItem,
  learningItemSchema,
  type SaveLearningItemInput,
  type UpdateLearningItemInput,
  type VaultQuery,
  type VaultResponse,
  vaultResponseSchema,
} from "@english-learning/shared";
import { apiFetch, apiJson, apiJsonBody } from "@/lib/api";

export type VaultFilters = Partial<VaultQuery>;

function buildVaultQueryString(filters: VaultFilters): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.type) params.set("type", filters.type);
  if (filters.mastery) params.set("mastery", filters.mastery);
  if (filters.status) params.set("status", filters.status);
  if (filters.page) params.set("page", String(filters.page));
  if (filters.limit) params.set("limit", String(filters.limit));
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

/** GET /api/learning-items — user-owned Vault with filters + pagination. */
export async function getVault(
  filters: VaultFilters,
  token: string | null,
): Promise<VaultResponse> {
  return apiJson(
    `/api/learning-items${buildVaultQueryString(filters)}`,
    token,
    vaultResponseSchema,
  );
}

/** POST /api/learning-items — save/upsert from analyzer, discovery or manual. */
export async function saveLearningItem(
  input: SaveLearningItemInput,
  token: string | null,
): Promise<LearningItem> {
  return apiJsonBody(
    "/api/learning-items",
    token,
    "POST",
    input,
    learningItemSchema,
  );
}

/** PATCH /api/learning-items/:id — edit fields and metadata. */
export async function updateLearningItem(
  itemId: string,
  input: UpdateLearningItemInput,
  token: string | null,
): Promise<LearningItem> {
  return apiJsonBody(
    `/api/learning-items/${encodeURIComponent(itemId)}`,
    token,
    "PATCH",
    input,
    learningItemSchema,
  );
}

/** POST /api/learning-items/:id/archive — archive or restore an item. */
export async function setLearningItemArchived(
  itemId: string,
  archived: boolean,
  token: string | null,
): Promise<LearningItem> {
  return apiJsonBody(
    `/api/learning-items/${encodeURIComponent(itemId)}/archive`,
    token,
    "POST",
    { archived },
    learningItemSchema,
  );
}

/** DELETE /api/learning-items/:id — 204 No Content. */
export async function deleteLearningItem(
  itemId: string,
  token: string | null,
): Promise<void> {
  await apiFetch(`/api/learning-items/${encodeURIComponent(itemId)}`, token, {
    method: "DELETE",
  });
}
