// The main screen. A Server Component: it reads the database directly and computes
// targets, totals, streak and coaching on the server — the browser just displays it.
import Link from "next/link";
import { requireUserId } from "@/lib/auth";
import { getEntries, getLatestWeight, getLoggedDays, getProfile } from "@/lib/data";
import { addDays, hourIn, isDay, labelDay, todayIn } from "@/lib/dates";
import { assessDay, currentStreak, dailyLine } from "@/lib/insights";
import { mealForHour } from "@/lib/meals";
import { sumTotals, targetsFor, weeksToGoal } from "@/lib/nutrition";
import AddFood from "@/components/AddFood";
import FoodLog from "@/components/FoodLog";
import Journey from "@/components/Journey";
import Ring from "@/components/Ring";
import WeightCard from "@/components/WeightCard";
import styles from "@/components/today.module.css";

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const userId = await requireUserId();
  const profile = (await getProfile(userId))!; // layout guarantees a profile
  const today = todayIn(profile.timezone);
  const { d } = await searchParams;
  const day = isDay(d) && d <= today ? d : today;
  const isToday = day === today;

  const [entries, latest, logged] = await Promise.all([
    getEntries(userId, day),
    getLatestWeight(userId, day),
    getLoggedDays(userId, addDays(today, -400)),
  ]);

  const weightKg = latest?.weightKg ?? profile.startWeightKg;
  const target = targetsFor(profile, weightKg);
  const totals = sumTotals(entries);
  const hour = hourIn(profile.timezone);
  const insight = assessDay(profile.goal, profile.diet, totals, target, isToday, hour);
  const streak = currentStreak(new Set(logged), today);
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const macros = [
    { label: "Protein", v: totals.protein, t: target.protein, color: "var(--sage)" },
    { label: "Carbs", v: totals.carbs, t: target.carbs, color: "var(--mist)" },
    { label: "Fat", v: totals.fat, t: target.fat, color: "var(--lav)" },
    { label: "Fibre", v: totals.fiber, t: target.fiber, color: "var(--peach)" },
  ];

  return (
    <main className="page stack">
      <header className="spread">
        <div>
          <h1>{isToday ? `${greeting}${profile.name ? `, ${profile.name}` : ""}` : labelDay(day, today)}</h1>
          <p className="muted" style={{ marginTop: 4 }}>{dailyLine(profile.goal, day)}</p>
        </div>
        <div className="row">
          {streak > 0 && (
            <span className={styles.streak} title="Days in a row with food logged">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                <path d="M12 2c1 4 5 6 5 11a5 5 0 01-10 0c0-2 1-3.5 2-4.5.3 1.5 1 2.5 2 3 0-3-1-6 1-9.5z" />
              </svg>
              {streak}-day streak
            </span>
          )}
          <nav className={styles.dayNav} aria-label="Change day">
            <Link href={`/today?d=${addDays(day, -1)}`} aria-label="Previous day">‹</Link>
            <Link href={`/today?d=${addDays(day, 1)}`} aria-label="Next day" aria-disabled={isToday}>›</Link>
          </nav>
        </div>
      </header>

      <div className="grid2">
        <div className="stack">
          <section className="card">
            <div className={styles.hero}>
              <Ring kcal={totals.kcal} target={target.kcal} goal={profile.goal} />
              <div className={styles.macros}>
                {macros.map((m) => (
                  <div className={styles.macro} key={m.label}>
                    <span>{m.label}</span>
                    <div className="bar" style={{ background: "var(--line)" }}>
                      <i style={{ width: `${Math.min(m.v / m.t, 1) * 100}%`, background: m.color }} />
                    </div>
                    <span className="num tiny">{Math.round(m.v)}/{m.t} g</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className={`card ${styles.insight}`} data-mood={insight.mood}>
            <div className="spread" style={{ alignItems: "start" }}>
              <h2 style={{ fontSize: 19, flex: "1 1 220px" }}>{insight.headline}</h2>
              {insight.mood !== "start" && (
                <div style={{ textAlign: "right" }}>
                  <div className={styles.score}>{insight.score}<span className="tiny">/10</span></div>
                  <span className="tiny">day score</span>
                </div>
              )}
            </div>
            {insight.notes.length > 0 && (
              <ul className="small" style={{ margin: "10px 0 0", paddingLeft: 18 }}>
                {insight.notes.map((n) => <li key={n}>{n}</li>)}
              </ul>
            )}
            {insight.suggestion && (
              <p className="small" style={{ marginTop: 12, padding: "10px 14px", borderRadius: 14, background: "var(--surface-solid)" }}>
                <strong>Idea for next:</strong> {insight.suggestion.text}{" "}
                <span className="muted num">(~{insight.suggestion.kcal} kcal, {insight.suggestion.protein} g protein)</span>
              </p>
            )}
          </section>

          <section className="card stack" style={{ gap: 14 }}>
            <Journey profile={profile} currentKg={weightKg} weeksLeft={weeksToGoal(profile, weightKg, target)} />
            <WeightCard key={day} day={day} current={latest?.day === day ? latest.weightKg : null} />
          </section>
        </div>

        <div className="stack">
          <AddFood key={day} day={day} defaultMeal={isToday ? mealForHour(hour) : "other"} />
          <section className="card">
            <div className="spread">
              <h2>{isToday ? "Today’s plate" : "Food log"}</h2>
              <span className="tiny num">{entries.length} item{entries.length === 1 ? "" : "s"}</span>
            </div>
            <FoodLog entries={entries} />
          </section>
        </div>
      </div>
    </main>
  );
}
