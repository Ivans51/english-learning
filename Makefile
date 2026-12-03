.PHONY: help install dev build check typecheck lint format test test-watch clean clean-web sw-help db-generate db-migrate db-seed smoke dev-web dev-api env-link encryption-key

# Port for the web dev server. Override to dodge stale service workers that
# another project may have registered on the default origin (blank screen):
#   make dev-web WEB_PORT=5174
WEB_PORT ?= 5173

help: ## Show available targets
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-16s %s\n", $$1, $$2}'

install: ## Install dependencies
	pnpm install

# Shared secrets live outside the repo (gitignored .env files are not copied
# into new worktrees). First run seeds them from this worktree; later worktrees
# just get symlinks. Override the location with `make env-link ENV_DIR=/path`.
ENV_DIR ?= $(HOME)/.config/english-learning

env-link: ## Link shared .env files from ~/.config/english-learning (Option A)
	@mkdir -p "$(ENV_DIR)"
	@test -f "$(ENV_DIR)/web.env" || cp apps/web/.env "$(ENV_DIR)/web.env" 2>/dev/null || cp apps/web/.env.example "$(ENV_DIR)/web.env"
	@test -f "$(ENV_DIR)/api.env" || cp apps/api/.env "$(ENV_DIR)/api.env" 2>/dev/null || cp apps/api/.env.example "$(ENV_DIR)/api.env"
	ln -sf "$(ENV_DIR)/web.env" apps/web/.env
	ln -sf "$(ENV_DIR)/api.env" apps/api/.env
	@echo "linked apps/web/.env and apps/api/.env -> $(ENV_DIR)"

encryption-key: ## Generate an AI_PROVIDER_ENCRYPTION_KEY (paste into apps/api/.env)
	@printf 'AI_PROVIDER_ENCRYPTION_KEY=%s\n' "$$(openssl rand -hex 32)"
	@echo "# add the line above to apps/api/.env (keep it secret; changing it makes stored keys unreadable)"

dev: ## Run all apps in dev mode
	pnpm dev

dev-web: ## Run web app only (override port: make dev-web WEB_PORT=5174)
	pnpm --filter @english-learning/web dev -- --port $(WEB_PORT)

dev-api: ## Run api only
	pnpm --filter @english-learning/api dev

build: ## Build all apps
	pnpm build

typecheck: ## Typecheck all workspaces
	pnpm -r typecheck

check: ## Run Biome + typecheck for all workspaces
	pnpm check

lint: ## Lint all workspaces (Biome)
	pnpm lint

format: ## Format all workspaces (Biome)
	pnpm format

test: ## Run all tests (Vitest)
	pnpm test

test-watch: ## Run tests in watch mode
	pnpm test:watch

db-generate: ## Generate Drizzle migrations
	pnpm --filter @english-learning/api db:generate

db-migrate: ## Apply Drizzle migrations
	pnpm --filter @english-learning/api db:migrate

db-push: ## Push schema directly (dev only)
	pnpm --filter @english-learning/api db:push

db-seed: ## Seed categories, words and topics (idempotent)
	pnpm --filter @english-learning/api db:seed

smoke: ## Run the API service-layer smoke check
	pnpm --filter @english-learning/api smoke

clean: ## Remove build artifacts and node_modules
	rm -rf node_modules apps/*/node_modules packages/*/node_modules
	rm -rf apps/web/dist apps/api/dist
	rm -rf .turbo apps/*/.turbo packages/*/.turbo

clean-web: ## Clear Vite's dependency cache (fixes stale transforms / blank screen)
	rm -rf apps/web/node_modules/.vite

sw-help: ## Print steps to clear a stale browser service worker (blank screen)
	@echo "Blank screen from a stale service worker on http://localhost:$(WEB_PORT)?"
	@echo "  1. DevTools > Application > Service Workers > Unregister"
	@echo "  2. DevTools > Application > Storage > Clear site data"
	@echo "  3. Hard reload (Ctrl/Cmd+Shift+R)"
	@echo "To avoid it entirely, use a dedicated port: make dev-web WEB_PORT=5174"
