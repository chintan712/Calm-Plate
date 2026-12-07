import { requireUserId } from "@/lib/auth";
import { getLatestWeight, getProfile } from "@/lib/data";
import { todayIn } from "@/lib/dates";
import { targetsFor } from "@/lib/nutrition";
import { buildPlan, portionLabel } from "@/lib/plan";

const DIET_NAME = { veg: "vegetarian", nonveg: "non-vegetarian", vegan: "vegan" } as const;

const TIPS = {
  gain: [
    "Eat every 2½ to 3 hours; six smaller meals are easier than three big ones.",
    "Add calories without volume: ghee on dal, nuts on poha, milk in oats.",
    "Drink water between meals rather than with them so you don’t fill up early.",
    "Do strength exercise 2 or 3 times a week so the gain is muscle, not only fat.",
  ],
  lose: [
    "Start meals with salad or soup. It fills you up with few calories.",
    "Keep protein in every meal; it keeps you full and protects muscle.",
    "Go easy on oil, sugar and fried snacks; they add up fastest.",
    "A 15 to 20 minute walk after meals helps more than you’d think.",
  ],
  maintain: [
    "Keep meal times regular. It steadies hunger.",
    "Half the plate vegetables, a quarter protein, a quarter grains.",
    "Weigh in once a week; small swings of 1 kg are normal water changes.",
  ],
};

export default async function PlanPage() {
  const userId = await requireUserId();
  const profile = (await getProfile(userId))!;
  const latest = await getLatestWeight(userId, todayIn(profile.timezone));
  const t = targetsFor(profile, latest?.weightKg ?? profile.startWeightKg);
  const plan = buildPlan(profile.diet, t.kcal);
  const proteinEst = plan.reduce((a, s) => a + s.options[0].scaledProtein, 0);

  return (
    <main className="page stack">
      <div>
        <h1>Your {DIET_NAME[profile.diet]} day plan</h1>
        <p className="muted" style={{ marginTop: 4 }}>
          Sized for {t.kcal.toLocaleString()} kcal and about {t.protein} g protein. Pick one option per meal. Portions are already scaled to your goal.
        </p>
      </div>

      {plan.map((slot) => (
        <section className="card" key={slot.id}>
          <div className="spread">
            <h2>{slot.label}</h2>
            <span className="row" style={{ gap: 8 }}>
              <span className="tiny">{slot.time}</span>
              <span className="pill num">~{slot.kcal} kcal</span>
            </span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, marginTop: 12 }}>
            {slot.options.map((o) => (
              <div key={o.name} style={{ padding: 14, borderRadius: 16, background: "var(--surface-solid)", border: "1px solid var(--line)" }}>
                <strong>{o.name}</strong>
                <p className="small muted" style={{ marginTop: 4 }}>{o.detail}</p>
                <p className="tiny" style={{ marginTop: 8 }}>
                  {portionLabel(o.factor)} · <span className="num">{o.scaledKcal} kcal · {o.scaledProtein} g protein</span>
                </p>
              </div>
            ))}
          </div>
        </section>
      ))}

      <section className="card">
        <h2>Habits that help</h2>
        <ul className="small" style={{ margin: "10px 0 0", paddingLeft: 18, display: "grid", gap: 6 }}>
          {TIPS[profile.goal].map((tip) => <li key={tip}>{tip}</li>)}
        </ul>
        {proteinEst < t.protein * 0.85 && (
          <p className="small" style={{ marginTop: 12 }}>
            Choosing the first option at each meal gives about {proteinEst} g protein. Add a protein-rich snack (curd, paneer, tofu, sprouts{profile.diet === "nonveg" ? ", eggs" : ""}) to reach {t.protein} g.
          </p>
        )}
        {t.bmi < 17 || t.bmi > 35 ? (
          <p className="tiny" style={{ marginTop: 12 }}>With a BMI of {t.bmi.toFixed(1)}, a check-up with a doctor or dietitian is a good idea alongside this plan.</p>
        ) : null}
      </section>
    </main>
  );
}
