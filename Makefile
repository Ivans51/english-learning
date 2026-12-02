.PHONY: help install dev build check typecheck lint format test test-watch clean clean-web sw-help db-generate db-migrate db-seed smoke dev-web dev-api

# Port for the web dev server. Override to dodge stale service workers that
# another project may have registered on the default origin (blank screen):
#   make dev-web WEB_PORT=5174
WEB_PORT ?= 5173

help: ## Show available targets
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-16s %s\n", $$1, $$2}'

install: ## Install dependencies
	pnpm install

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
