# Technology Stack

## Core

| Layer               | Technology | Version |
| ------------------- | ---------- | ------- |
| Package Manager     | pnpm       | 9.15.0  |
| Build Orchestration | Turborepo  | 2.11.14 |
| Language            | TypeScript | 5.9.3   |
| Linting/Format      | Biome      | 2.6.9   |

## Frontend (apps/web)

| Concern             | Technology              | Version          |
| ------------------- | ----------------------- | ---------------- |
| Framework           | React                   | 19.3.1           |
| Build Tool          | Vite                    | 8.4.0            |
| Routing             | React Router            | 7.18.7           |
| State/Data Fetching | TanStack Query          | 5.108.4          |
| Forms               | React Hook Form + Zod   | 7.92.0 / 4.6.7   |
| UI Primitives       | Radix UI + CVA          | 1.8.1 / 0.7.1    |
| Styling             | Tailwind CSS            | 4.3.5            |
| Auth                | @clerk/react            | 6.19.7           |
| i18n                | i18next + react-i18next | 27.2.11 / 18.0.3 |
| Analytics           | @vercel/analytics       | 2.0.1            |
| Error Tracking      | @sentry/react           | 11.21.0          |

## Backend (apps/api)

| Concern        | Technology                        | Version        |
| -------------- | --------------------------------- | -------------- |
| Framework      | Hono                              | 4.13.23        |
| Auth           | @hono/clerk-auth                  | 3.1.1          |
| Validation     | @hono/zod-validator               | 0.9.1          |
| Database       | Neon PostgreSQL + Drizzle ORM     | 1.2.2 / 0.45.4 |
| Object Storage | Neon Object Storage (stub upload) | —              |
| AI (Default)   | Mistral AI                        | 4.0.0          |
| AI (BYOK)      | OpenAI-compatible                 | —              |
| Encryption     | Web Crypto API (AES-256-GCM)      | —              |
| TTS/STT        | Cloudflare Workers AI             | —              |
| Error Tracking | @sentry/node                      | 11.21.0        |
| Rate Limiting  | Custom (fixed-window)             | —              |

## Shared (packages/shared)

| Concern | Technology | Version |
| ------- | ---------- | ------- |
| Schemas | Zod        | 4.6.7   |

## Infrastructure

| Service          | Purpose                                   |
| ---------------- | ----------------------------------------- |
| Clerk            | Authentication (Identity, Sessions, JWT)  |
| Neon             | Serverless PostgreSQL + Object Storage    |
| Mistral          | Default AI model (mistral-small-latest)   |
| Vercel           | Deployment (Web: static, API: serverless) |
| Sentry           | Error tracking (free tier)                |
| UptimeRobot      | Health monitoring                         |
| Vercel Analytics | Page views (free)                         |
