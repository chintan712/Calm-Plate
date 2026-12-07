"use client";
// Keeps unfinished work (typed text, photos, an estimate being reviewed, unsaved settings)
// in this browser's localStorage, so switching tabs, reloading or a phone locking loses nothing.
// Drafts are cleared once saved, after 3 days, or when the user signs out.

const PREFIX = "calmplate.draft.";
const MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;

type Pending = { value: unknown; fallback?: (v: unknown) => unknown };
const pending = new Map<string, Pending>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify({ savedAt: Date.now(), value }));
    return true;
  } catch {
    return false; // storage full or blocked (e.g. some private modes)
  }
}

function pruneOld() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (!k?.startsWith(PREFIX)) continue;
      const saved = JSON.parse(localStorage.getItem(k) || "null");
      if (!saved || Date.now() - Number(saved.savedAt) > MAX_AGE_MS) localStorage.removeItem(k);
    }
  } catch {
    /* ignore */
  }
}

export function loadDraft<T>(key: string): T | null {
  try {
    pruneOld();
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw).value as T) : null;
  } catch {
    return null;
  }
}

/** Saves after a short pause in typing. `fallback` is tried if storage is full (e.g. drop photos). */
export function saveDraft<T>(key: string, value: T, fallback?: (v: T) => T) {
  pending.set(key, { value, fallback: fallback as Pending["fallback"] });
  clearTimeout(timers.get(key));
  timers.set(key, setTimeout(() => flushDraft(key), 400));
}

/** Writes a waiting draft immediately (used when leaving the page or the component). */
export function flushDraft(key: string) {
  const p = pending.get(key);
  clearTimeout(timers.get(key));
  if (!p) return;
  pending.delete(key);
  if (!write(key, p.value) && p.fallback) write(key, p.fallback(p.value));
}

export function clearDraft(key: string) {
  pending.delete(key);
  clearTimeout(timers.get(key));
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    /* ignore */
  }
}

/** Removes every draft from this browser (called on sign-out, so the next person sees nothing). */
export function clearAllDrafts() {
  pending.clear();
  timers.forEach((t) => clearTimeout(t));
  timers.clear();
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX)) localStorage.removeItem(k);
    }
  } catch {
    /* ignore */
  }
}

// Save anything still waiting the moment the tab is hidden or the page is closed.
if (typeof window !== "undefined") {
  const flushAll = () => [...pending.keys()].forEach(flushDraft);
  window.addEventListener("pagehide", flushAll);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushAll();
  });
}
