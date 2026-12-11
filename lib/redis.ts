// Optional in-memory cache: Upstash Redis (free tier) through its REST API, so it works on
// Vercel's serverless functions with no extra package. With no env vars set, every call is a
// no-op and the app reads straight from Postgres. A failure never breaks a request: it counts
// as a cache miss.
import "server-only";

const BASE = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

async function command<T>(args: (string | number)[]): Promise<T | null> {
  if (!BASE || !TOKEN) return null;
  try {
    const res = await fetch(BASE, {
      method: "POST",
      headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
      body: JSON.stringify(args),
      cache: "no-store",
      signal: AbortSignal.timeout(800), // slower than Postgres would be: give up and use the database
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { result?: T };
    return data.result ?? null;
  } catch (err) {
    console.warn(`redis ${args[0]} failed:`, err instanceof Error ? err.message : err);
    return null;
  }
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const raw = await command<string>(["GET", key]);
  if (raw == null) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds: number) {
  await command(["SET", key, JSON.stringify(value), "EX", ttlSeconds]);
}

export async function cacheDel(key: string) {
  await command(["DEL", key]);
}
