// Progress from starting weight to target weight, as a gentle path with a marker.
import type { Profile } from "@/lib/nutrition";
import styles from "./today.module.css";

export default function Journey({ profile, currentKg, weeksLeft }: { profile: Profile; currentKg: number; weeksLeft: number | null }) {
  const { goal, startWeightKg: start, targetWeightKg: target } = profile;

  if (goal === "maintain" || !target) {
    const diff = currentKg - start;
    return (
      <div>
        <h3>Your steady zone</h3>
        <p className="small muted" style={{ marginTop: 4 }}>
          {goal === "maintain"
            ? `Now ${currentKg.toFixed(1)} kg — ${Math.abs(diff) < 1 ? "holding steady. Lovely." : `${diff > 0 ? "+" : ""}${diff.toFixed(1)} kg since you started.`}`
            : "Add a target weight in Settings to see your journey."}
        </p>
      </div>
    );
  }

  const total = target - start;
  const done = currentKg - start;
  const pct = Math.max(0, Math.min(1, total === 0 ? 1 : done / total));
  const remaining = Math.abs(target - currentKg);
  const reached = pct >= 1;

  return (
    <div>
      <div className="spread">
        <h3>Your journey</h3>
        <span className="pill lav">{Math.round(pct * 100)}% there</span>
      </div>
      <div className={styles.journey} role="img" aria-label={`${Math.round(pct * 100)}% of the way from ${start} kg to ${target} kg`}>
        <i style={{ width: `${pct * 100}%` }} />
        <b style={{ left: `${pct * 100}%` }} />
      </div>
      <div className="spread tiny">
        <span>Start {start.toFixed(1)} kg</span>
        <span>Goal {target.toFixed(1)} kg</span>
      </div>
      <p className="small" style={{ marginTop: 10 }}>
        {reached
          ? "You reached your goal. Set a new one, or switch to Maintain to hold it."
          : `${remaining.toFixed(1)} kg to ${goal === "gain" ? "gain" : "lose"}${weeksLeft ? ` — about ${weeksLeft} weeks at your pace` : ""}. ${done !== 0 && Math.sign(done) === Math.sign(total) ? `You’ve already ${goal === "gain" ? "gained" : "lost"} ${Math.abs(done).toFixed(1)} kg.` : ""}`}
      </p>
    </div>
  );
}
