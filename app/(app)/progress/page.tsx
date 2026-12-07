import Link from "next/link";
import { requireUserId } from "@/lib/auth";
import { getDailyTotals, getLoggedDays, getProfile, getWeights } from "@/lib/data";
import { addDays, labelDay, todayIn } from "@/lib/dates";
import { badges, bestStreak, currentStreak } from "@/lib/insights";
import { isOnTarget, targetsFor } from "@/lib/nutrition";
import styles from "./progress.module.css";

const RANGE = 30;

export default async function ProgressPage() {
  const userId = await requireUserId();
  const profile = (await getProfile(userId))!;
  const today = todayIn(profile.timezone);
  const from = addDays(today, -(RANGE - 1));

  const [totals, weights, logged, allWeights] = await Promise.all([
    getDailyTotals(userId, from, today),
    getWeights(userId, from),
    getLoggedDays(userId, addDays(today, -400)),
    getWeights(userId, "1900-01-01"),
  ]);

  const latestKg = allWeights.at(-1)?.weightKg ?? profile.startWeightKg;
  const target = targetsFor(profile, latestKg);
  const byDay = new Map(totals.map((t) => [t.day, t]));
  const days = Array.from({ length: RANGE }, (_, i) => addDays(from, i));

  const last7 = totals.filter((t) => t.day > addDays(today, -7));
  const avg7 = last7.length ? last7.reduce((a, t) => a + t.kcal, 0) / last7.length : 0;
  const zoneDays = totals.filter((t) => isOnTarget(profile.goal, t.kcal, target.kcal)).length;
  const proteinDays = totals.filter((t) => t.protein >= target.protein * 0.9).length;
  const streak = currentStreak(new Set(logged), today);
  const best = bestStreak(logged);
  const change = allWeights.length ? latestKg - profile.startWeightKg : 0;
  const earned = badges({ best, daysOnTarget: zoneDays, proteinDays, weighIns: allWeights.length, totalDays: logged.length });

  const maxKcal = Math.max(target.kcal * 1.35, ...totals.map((t) => t.kcal));

  // Weight line: x by day index, y scaled to the weight range (+ target line if set).
  const wPts = weights.map((w) => ({ x: days.indexOf(w.day), y: w.weightKg })).filter((p) => p.x >= 0);
  const ys = [...wPts.map((p) => p.y), ...(profile.targetWeightKg ? [profile.targetWeightKg] : [])];
  const yMin = Math.min(...ys, latestKg) - 1;
  const yMax = Math.max(...ys, latestKg) + 1;
  const sx = (x: number) => (x / (RANGE - 1)) * 100;
  const sy = (y: number) => 100 - ((y - yMin) / (yMax - yMin)) * 100;

  const stats = [
    { label: "Current streak", value: `${streak} day${streak === 1 ? "" : "s"}`, sub: `Best: ${best}` },
    { label: "7-day average", value: last7.length ? `${Math.round(avg7).toLocaleString()} kcal` : "No logs yet", sub: `Goal ${target.kcal.toLocaleString()}` },
    { label: "Days in your zone", value: `${zoneDays} / ${totals.length || 0}`, sub: "last 30 days logged" },
    {
      label: profile.goal === "lose" ? "Weight lost" : profile.goal === "gain" ? "Weight gained" : "Weight change",
      value: `${change > 0 ? "+" : ""}${change.toFixed(1)} kg`,
      sub: `Now ${latestKg.toFixed(1)} kg`,
    },
  ];

  return (
    <main className="page stack">
      <div>
        <h1>Your progress</h1>
        <p className="muted" style={{ marginTop: 4 }}>Look at the trend, not any single day. Small, steady steps win.</p>
      </div>

      <section className={styles.stats}>
        {stats.map((s) => (
          <div className="card" key={s.label}>
            <span className="tiny">{s.label}</span>
            <div className={`${styles.big} num`}>{s.value}</div>
            <span className="tiny">{s.sub}</span>
          </div>
        ))}
      </section>

      <section className="card">
        <div className="spread">
          <h2>Calories, last 30 days</h2>
          <span className="tiny">Green = in your zone · line = goal</span>
        </div>
        <div className={styles.chart} role="img" aria-label="Daily calories for the last 30 days">
          <div className={styles.goalLine} style={{ bottom: `${(target.kcal / maxKcal) * 100}%` }} />
          {days.map((d) => {
            const t = byDay.get(d);
            const k = t?.kcal ?? 0;
            const zone = t && isOnTarget(profile.goal, k, target.kcal);
            return (
              <Link key={d} href={`/today?d=${d}`} className={styles.col} title={`${labelDay(d, today)}: ${Math.round(k)} kcal`}>
                <i style={{ height: `${(k / maxKcal) * 100}%`, background: zone ? "var(--sage)" : k ? "var(--mist)" : "transparent" }} />
              </Link>
            );
          })}
        </div>
        <div className="spread tiny" style={{ marginTop: 6 }}>
          <span>{labelDay(from, today, "short")}</span>
          <span>Today</span>
        </div>
      </section>

      <section className="card">
        <div className="spread">
          <h2>Weight</h2>
          {profile.targetWeightKg && <span className="pill lav">Goal {profile.targetWeightKg} kg</span>}
        </div>
        {wPts.length >= 2 ? (
          <div className={styles.wchart}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Weight trend">
              {profile.targetWeightKg && (
                <line x1="0" x2="100" y1={sy(profile.targetWeightKg)} y2={sy(profile.targetWeightKg)} stroke="var(--lav)" strokeDasharray="2 2" vectorEffect="non-scaling-stroke" strokeWidth="1.5" />
              )}
              <polyline points={wPts.map((p) => `${sx(p.x)},${sy(p.y)}`).join(" ")} fill="none" stroke="var(--sage)" strokeWidth="3" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
            </svg>
            <div className={styles.wlabels}>
              <span className="tiny num">{yMax.toFixed(0)} kg</span>
              <span className="tiny num">{yMin.toFixed(0)} kg</span>
            </div>
          </div>
        ) : (
          <p className="muted small" style={{ marginTop: 8 }}>Log your weight on the Today page a couple of times a week and your trend will appear here.</p>
        )}
      </section>

      <section className="card">
        <h2>Milestones</h2>
        <div className={styles.badges}>
          {earned.map((b) => (
            <div key={b.id} className={styles.badge} data-earned={b.earned}>
              <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
                <circle cx="12" cy="12" r="10" fill={b.earned ? "var(--sage-soft)" : "var(--line)"} />
                <path d="M7.5 12.5l3 3 6-6.5" fill="none" stroke={b.earned ? "var(--sage-deep)" : "var(--muted)"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity={b.earned ? 1 : 0.4} />
              </svg>
              <div>
                <strong className="small">{b.label}</strong>
                <div className="tiny">{b.earned ? "Earned" : b.hint}</div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
