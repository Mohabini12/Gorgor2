import { drizzle, NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

function create() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required");
  }
  const pool = new Pool({
    connectionString: databaseUrl,
    max: 1,
    maxUses: 1,
    idleTimeoutMillis: 1000,
  });
  return { pool, db: drizzle(pool, { schema }) };
}

export const pool = new Proxy({} as Pool, {
  get(_t, prop) {
    const p = create().pool as any;
    const v = p[prop];
    return typeof v === "function" ? v.bind(p) : v;
  },
});

export const db = new Proxy({} as NodePgDatabase<typeof schema>, {
  get(_t, prop) {
    const d = create().db as any;
    const v = d[prop];
    return typeof v === "function" ? v.bind(d) : v;
  },
});

export * from "./schema";
