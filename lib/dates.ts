// All "days" are plain YYYY-MM-DD strings in the user's own time zone,
// so a meal eaten at 11 pm in Toronto lands on the right day.

export const isDay = (s: unknown): s is string =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z"));

export function safeTimeZone(tz: string | null | undefined): string {
  if (!tz) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

/** Today's date in a time zone, as YYYY-MM-DD ("en-CA" formats dates that way). */
export function todayIn(tz: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTimeZone(tz),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function addDays(day: string, n: number): string {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86_400_000);
}

export function labelDay(day: string, today: string, style: "long" | "short" = "long"): string {
  if (day === today) return "Today";
  if (day === addDays(today, -1)) return "Yesterday";
  return new Date(day + "T12:00:00Z").toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(style === "short" ? { weekday: undefined } : {}),
  });
}

/** Hour of day in the user's zone — used for "Good morning" and the default meal. */
export function hourIn(tz: string): number {
  return Number(
    new Intl.DateTimeFormat("en-US", { timeZone: safeTimeZone(tz), hour: "numeric", hourCycle: "h23" }).format(new Date()),
  );
}
