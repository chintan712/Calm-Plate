// The day's calorie ring. Pure SVG + CSS animation, rendered on the server.
import { onTargetBand, type Goal } from "@/lib/nutrition";
import styles from "./today.module.css";

export default function Ring({ kcal, target, goal }: { kcal: number; target: number; goal: Goal }) {
  const R = 88;
  const C = 2 * Math.PI * R;
  const pct = Math.min(kcal / target, 1);
  const band = onTargetBand(goal, target);
  const over = goal !== "gain" && kcal > band.high;
  const inZone = kcal >= band.low && !over;
  const color = over ? "var(--peach)" : inZone ? "var(--sage)" : "var(--mist)";
  const left = Math.round(target - kcal);

  return (
    <div className={styles.ring} data-zone={inZone ? "in" : over ? "over" : "building"}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <circle cx="100" cy="100" r={R} fill="none" stroke="var(--sage-soft)" strokeWidth="16" />
        <circle
          className={styles.arc}
          cx="100"
          cy="100"
          r={R}
          fill="none"
          stroke={color}
          strokeWidth="16"
          strokeLinecap="round"
          strokeDasharray={C}
          style={{ ["--c" as string]: C, ["--off" as string]: C * (1 - pct), strokeDashoffset: C * (1 - pct) }}
          transform="rotate(-90 100 100)"
        />
      </svg>
      <div className={styles.ringCenter}>
        <span className={`${styles.ringNum} num`}>{Math.round(kcal).toLocaleString()}</span>
        <span className="tiny">of {target.toLocaleString()} kcal</span>
        <span className="small" style={{ fontWeight: 800, color: over ? "var(--peach)" : inZone ? "var(--sage-deep)" : "var(--muted)" }}>
          {over ? `${Math.abs(left).toLocaleString()} over` : left > 0 ? `${left.toLocaleString()} to go` : "Goal reached"}
        </span>
      </div>
    </div>
  );
}
