import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUserId } from "@/lib/auth";
import styles from "./landing.module.css";

export default async function Landing() {
  if (await currentUserId()) redirect("/today");

  return (
    <main className={styles.wrap}>
      <section className={styles.hero}>
        <div className={styles.copy}>
          <span className="pill">Gain, lose or maintain — at your pace</span>
          <h1 className={styles.title}>Eat calmly. Track gently. Reach your goal.</h1>
          <p className={styles.lede}>
            Describe a meal or snap a few photos. Calm Plate estimates calories, protein and more, keeps your daily log,
            and guides you kindly toward the weight that’s right for you.
          </p>
          <div className="row">
            <Link className="btn primary" href="/login">
              Start for free
            </Link>
            <span className="tiny">No password needed — sign in with an email link.</span>
          </div>
        </div>
        <div className={styles.art} aria-hidden="true">
          <svg viewBox="0 0 240 240">
            <circle cx="120" cy="120" r="96" fill="none" stroke="var(--sage-soft)" strokeWidth="18" />
            <circle className={styles.arc} cx="120" cy="120" r="96" fill="none" stroke="var(--sage)" strokeWidth="18" strokeLinecap="round" strokeDasharray="603" strokeDashoffset="150" transform="rotate(-90 120 120)" />
            <circle cx="120" cy="120" r="64" fill="var(--surface-solid)" />
            <circle cx="104" cy="108" r="16" fill="var(--peach)" opacity=".85" />
            <circle cx="136" cy="112" r="13" fill="var(--lav)" opacity=".8" />
            <circle cx="120" cy="138" r="18" fill="var(--mist)" opacity=".75" />
            <path d="M92 132c10-4 18 2 24 10" stroke="var(--sage-deep)" strokeWidth="5" fill="none" strokeLinecap="round" />
          </svg>
        </div>
      </section>

      <section className={styles.features}>
        {[
          ["Snap or type", "Several photos at once, or a quick note like “2 rotis and dal”."],
          ["Your goal, your numbers", "Targets for calories, protein, carbs, fat and fibre, set for gaining, losing or maintaining."],
          ["Kind progress", "Streaks, a weight journey, badges and a daily nudge — never guilt."],
          ["Meal plans", "Veg, non-veg or vegan day plans, sized to your calorie goal."],
        ].map(([h, p]) => (
          <div className="card" key={h}>
            <h3>{h}</h3>
            <p className="muted small" style={{ marginTop: 6 }}>{p}</p>
          </div>
        ))}
      </section>
      <p className="tiny" style={{ textAlign: "center", marginTop: 32 }}>
        Estimates are approximate and not medical advice.
      </p>
    </main>
  );
}
