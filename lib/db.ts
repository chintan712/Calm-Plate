import postgres from "postgres";

// Supabase Postgres via its connection pooler (Supavisor, "Transaction" mode, port 6543).
// That mode suits Vercel's short-lived serverless functions, but it doesn't support
// prepared statements — hence `prepare: false`.
//
// The client is created once per server instance and reused across requests.
let client: postgres.Sql | null = null;

function db() {
  if (!client) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    client = postgres(url, {
      prepare: false,
      max: 5, // a few connections per function instance is plenty
      idle_timeout: 20, // seconds — release idle connections quickly
      connect_timeout: 10,
    });
  }
  return client;
}

/**
 * Tagged-template query helper. Values are sent as parameters ($1, $2 …),
 * so this is safe from SQL injection:
 *   const rows = await sql<{ id: number }>`select id from food_entries where user_id = ${uid}`;
 */
export async function sql<T = Record<string, unknown>>(
  strings: TemplateStringsArray,
  ...values: unknown[]
): Promise<T[]> {
  // postgres.js accepts these values at runtime; its strict parameter types don't model `unknown`.
  const rows = await db()(strings, ...(values as postgres.ParameterOrFragment<never>[]));
  return rows as unknown as T[];
}

/** Postgres `numeric` and `bigint` columns arrive as strings — turn them into numbers. */
export const num = (v: unknown): number => (v == null ? 0 : Number(v));
