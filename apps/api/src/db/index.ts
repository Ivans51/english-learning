import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { env } from "../config/env";
import { noDbError } from "../lib/errors";
import * as schema from "./schema";

/**
 * Single Neon connection for the whole API.
 *
 * `db` stays `null` while `DATABASE_URL` is unset (the API boots anyway);
 * routes must go through `getDb()`, which turns that into a 503 `NO_DB`
 * response instead of a crash.
 */
export const db = env.DATABASE_URL
  ? drizzle(neon(env.DATABASE_URL), { schema })
  : null;

export type Db = NonNullable<typeof db>;

export function getDb(): Db {
  if (!db) throw noDbError();
  return db;
}

export { schema };
