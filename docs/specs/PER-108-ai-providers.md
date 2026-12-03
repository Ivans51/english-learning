# [Plan] Bring-your-own AI provider + remove daily AI quota (PER-108)

- **Author(s)**: Agent (for PER-108)
- **Date**: 2026-12-03
- **Status**: Implemented (2026-12-03)
- **Related Issues / PRs**: Linear PER-108 (AI providers); labels: English Learn
- **Depends on**: PER-99 (backend project), PER-107 (study/chat), PER-103 (observability)
- **Stack decisions**: additive migration only; one `ai_providers` table; the API key is encrypted at rest (AES-256-GCM) and never returned to the client; any OpenAI-compatible endpoint is supported; the server's `MISTRAL_API_KEY` remains the fallback when a user has no active provider; the per-user daily quota is removed entirely.

## 1. Executive Summary & Problem Statement

Until now every AI call went to a single server-owned Mistral key, and a per-user daily counter (`AI_DAILY_LIMIT` / `AI_CHAT_DAILY_LIMIT`, checked in `assertDailyQuota` / `assertChatQuota`) capped usage. That has two problems:

1. Students cannot use a provider or model they already pay for (OpenAI, OpenRouter, Groq, a local Ollama/LM Studio server, …).
2. The daily cap blocks legitimate use and is the first thing to tune or remove once real providers are in play.

PER-108 adds a **Settings → AI providers** panel where a user can register one or more OpenAI-compatible providers (name, base URL, API key, model) and choose which one is **active**. The active provider is used for every AI generation (word/topic explanations, practice chat, dictation sentences). When no provider is active, the server falls back to its own Mistral key. The daily AI quota is removed.

## 2. Goals & Non-Goals

### Goals

- [ ] A user can add / list / update / delete OpenAI-compatible providers.
- [ ] Exactly one provider per user is **active**; the first one added becomes active automatically.
- [ ] The active provider is used by the AI layer; otherwise fall back to Mistral.
- [ ] The API key is encrypted at rest and **never** returned to the client (only `hasApiKey`).
- [ ] Remove `AI_DAILY_LIMIT` / `AI_CHAT_DAILY_LIMIT` and the `assertDailyQuota` / `assertChatQuota` guards.
- [ ] `pnpm check` green; `pnpm db:generate` produces one additive migration; `pnpm smoke` passes.

### Non-Goals

- No streaming, tool/function calling, or provider capability probing.
- No per-provider model lists (the user types the model id).
- No client-side key storage — keys live only in Neon.
- No change to the AI rate limit (per-IP) or the `{ error, code }` contract.

## 3. Data model (additive)

```ts
// db/schema.ts
export const aiProviders = pgTable("ai_providers", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  baseUrl: text("base_url").notNull(),
  apiKey: text("api_key").notNull(), // server-side only
  model: text("model").notNull(),
  isActive: boolean("is_active").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
```

Migration `0005_*.sql` creates the table and the `user_id → users.id` FK (`ON DELETE cascade`). Deleting a user removes their providers.

## 4. Shared contracts (`packages/shared`)

New `schemas/provider.ts` (exported from `index.ts`):

```ts
export const aiProviderSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  baseUrl: z.string(),
  model: z.string(),
  isActive: z.boolean(),
  hasApiKey: z.boolean(), // never the key itself
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const createAiProviderSchema = z.object({
  name: z.string().trim().min(1).max(60),
  baseUrl: /* valid URL string */,
  apiKey: z.string().trim().min(1),
  model: z.string().trim().min(1).max(120),
});

export const updateAiProviderSchema = /* all optional, at least one */;
```

## 5. API

New module `modules/providers/`:

| Method | Path                          | Body                     | Description                               |
| ------ | ----------------------------- | ------------------------ | ----------------------------------------- |
| GET    | `/api/providers`              | –                        | List the user's providers (no key)        |
| POST   | `/api/providers`              | `createAiProviderSchema` | Add a provider (first becomes active)     |
| PATCH  | `/api/providers/:id`          | `updateAiProviderSchema` | Update name / URL / key / model           |
| POST   | `/api/providers/:id/activate` | –                        | Make this the active provider             |
| DELETE | `/api/providers/:id`          | –                        | Remove; promotes another if it was active |

`providers.service.ts` exposes `listProviders`, `createProvider`, `updateProvider`, `deleteProvider`, `activateProvider`, and `getActiveProviderConfig(userId)` (returns `{ baseUrl, apiKey, model }` for the AI layer, or `null`).

### Encryption at rest

`lib/encryption.ts` provides `encryptSecret` / `decryptSecret` (AES-256-GCM, key from `AI_PROVIDER_ENCRYPTION_KEY`). Stored values are `v1:<iv>:<tag>:<ciphertext>` (base64). The service encrypts the key on create/update and decrypts it in `getActiveProviderConfig`; the public shape only ever exposes `hasApiKey`. A value without the `v1:` prefix (a row written before encryption existed) is returned as-is, so existing providers keep working until re-saved. Without `AI_PROVIDER_ENCRYPTION_KEY`, saving a provider returns `503 ENCRYPTION_NOT_CONFIGURED`.

## 6. AI layer

`lib/mistral.ts` becomes the single AI adapter with two backends:

- **Mistral** (default) — unchanged behaviour, used when no provider is passed.
- **OpenAI-compatible** — `POST {baseUrl}/chat/completions` with `Authorization: Bearer <key>`, `response_format: { type: "json_object" }`, optional `max_tokens`.

Both paths share the same JSON-parse + Zod-validate step. `completeJson` / `completeChatJson` accept an optional `provider`; `ai.service.ts` resolves the active provider per user via `getActiveProviderConfig` and passes it through. `ai_usage_logs.model` records the model actually used.

## 7. Quota removal

- Deleted `assertDailyQuota` and `assertChatQuota` and all call sites in `ai.service.ts`.
- Removed `AI_DAILY_LIMIT` and `AI_CHAT_DAILY_LIMIT` from `config/env.ts` and `.env.example`.
- Removed `quotaExceededError` (`AI_QUOTA_EXCEEDED`) from `lib/errors.ts` and its UI notice in `AiErrorNotice.tsx`.
- `ai_usage_logs` is still written on every successful generation (now for cost observability only, not enforcement).

AI generation is now limited only by the per-IP AI rate limit (`AI_RATE_LIMIT_*`).

## 8. Web

- `features/profile/providers.api.ts` + `hooks/useProviders.ts` — query + mutations (create / update / activate / delete) with list invalidation.
- `features/profile/components/ProviderSettings.tsx` — add form (name, base URL, API key, model) and a list with an **Active** badge, **Use** and **Delete** actions.
- Rendered on the Profile (settings) page below the profile form.

## 9. Verification

1. `pnpm check` clean (Biome + tsc).
2. `pnpm db:generate` → one `0005_*.sql` adding `ai_providers`.
3. `pnpm db:migrate` applies cleanly.
4. `pnpm smoke` — provider create/list/activate/update/delete checks pass alongside the existing service checks.
5. With an active provider, an uncached explain/chat call hits that provider's `baseUrl` and records its model in `ai_usage_logs`.
6. With no provider, the server Mistral key is used as before.
7. No `429 AI_QUOTA_EXCEEDED` is ever returned; the daily cap no longer applies.

## 10. Constraints (must not slip)

- `db/schema.ts` single schema file; migrations additive only.
- API keys never leave the API — the public shape exposes `hasApiKey` only.
- Error shape stays `{ error, code }`; missing secrets never crash boot.
- `pnpm check` green before pushing.
