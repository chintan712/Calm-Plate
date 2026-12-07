// Pure functions: no database, no AI. Everything here runs on your server for free.

export type Goal = "gain" | "lose" | "maintain";
export type Pace = "gentle" | "steady" | "faster";
export type Diet = "veg" | "nonveg" | "vegan";

export type Profile = {
  name: string | null;
  sex: "female" | "male";
  age: number;
  heightCm: number;
  startWeightKg: number;
  activity: number;
  goal: Goal;
  targetWeightKg: number | null;
  pace: Pace;
  diet: Diet;
  timezone: string;
};

export type Totals = { kcal: number; protein: number; carbs: number; fat: number; fiber: number };

export type Targets = Totals & {
  bmr: number;
  tdee: number;
  adjustment: number; // kcal above (+) or below (−) maintenance
  weeklyChangeKg: number; // expected change per week
  bmi: number;
  floorApplied: boolean; // true when a weight-loss goal was raised to a safe minimum
};

export const ACTIVITY = [
  { value: 1.2, label: "Mostly sitting", hint: "Desk work, little walking" },
  { value: 1.375, label: "Lightly active", hint: "Walks, housework, 1 to 3 light workouts" },
  { value: 1.55, label: "Moderately active", hint: "Exercise 3 to 5 days a week" },
  { value: 1.725, label: "Very active", hint: "Hard exercise most days" },
] as const;

// Daily calorie change from maintenance. ~7,700 kcal ≈ 1 kg of body weight.
const PACE_KCAL: Record<Exclude<Goal, "maintain">, Record<Pace, number>> = {
  gain: { gentle: 250, steady: 400, faster: 550 },
  lose: { gentle: -250, steady: -450, faster: -650 },
};

// Protein per kg of body weight. Higher when losing, to protect muscle.
const PROTEIN_PER_KG: Record<Goal, number> = { gain: 1.5, lose: 1.8, maintain: 1.3 };

const round10 = (n: number) => Math.round(n / 10) * 10;

export function bmi(weightKg: number, heightCm: number) {
  return weightKg / (heightCm / 100) ** 2;
}

export function healthyRange(heightCm: number) {
  const m2 = (heightCm / 100) ** 2;
  return { min: 18.5 * m2, max: 24.9 * m2 };
}

/** Mifflin-St Jeor: the most accurate simple formula for resting energy use. */
export function bmrOf(p: Pick<Profile, "sex" | "age" | "heightCm">, weightKg: number) {
  return 10 * weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === "male" ? 5 : -161);
}

export function targetsFor(p: Profile, currentWeightKg: number): Targets {
  const bmr = bmrOf(p, currentWeightKg);
  const tdee = bmr * p.activity;
  const adjustment = p.goal === "maintain" ? 0 : PACE_KCAL[p.goal][p.pace];

  let kcal = round10(tdee + adjustment);
  let floorApplied = false;
  if (p.goal === "lose") {
    // Never plan below resting needs or below the common safe minimum.
    const floor = Math.max(p.sex === "male" ? 1500 : 1200, round10(bmr));
    if (kcal < floor) {
      kcal = floor;
      floorApplied = true;
    }
  }

  // Use the lower of current/target weight for protein when losing, so it stays realistic.
  const proteinWeight =
    p.goal === "lose" && p.targetWeightKg ? Math.min(currentWeightKg, Math.max(p.targetWeightKg, 40)) : currentWeightKg;
  const protein = Math.round(proteinWeight * PROTEIN_PER_KG[p.goal]);
  const fat = Math.round((kcal * 0.28) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  const fiber = Math.round((kcal / 1000) * 14);

  const realAdjustment = kcal - tdee;
  return {
    kcal,
    protein,
    carbs,
    fat,
    fiber,
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    adjustment: Math.round(realAdjustment),
    weeklyChangeKg: (realAdjustment * 7) / 7700,
    bmi: bmi(currentWeightKg, p.heightCm),
    floorApplied,
  };
}

export function sumTotals(items: Partial<Totals>[]): Totals {
  return items.reduce<Totals>(
    (a, i) => ({
      kcal: a.kcal + (i.kcal ?? 0),
      protein: a.protein + (i.protein ?? 0),
      carbs: a.carbs + (i.carbs ?? 0),
      fat: a.fat + (i.fat ?? 0),
      fiber: a.fiber + (i.fiber ?? 0),
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 },
  );
}

/** The calorie band that counts as "on target" for the day, by goal. */
export function onTargetBand(goal: Goal, kcalTarget: number) {
  if (goal === "gain") return { low: kcalTarget * 0.92, high: kcalTarget * 1.15 };
  if (goal === "lose") return { low: kcalTarget * 0.85, high: kcalTarget * 1.05 };
  return { low: kcalTarget * 0.9, high: kcalTarget * 1.1 };
}

export function isOnTarget(goal: Goal, kcal: number, kcalTarget: number) {
  const b = onTargetBand(goal, kcalTarget);
  return kcal >= b.low && kcal <= b.high;
}

/** Rough weeks to reach the target weight at the planned pace. */
export function weeksToGoal(p: Profile, currentWeightKg: number, t: Targets): number | null {
  if (p.goal === "maintain" || !p.targetWeightKg) return null;
  const left = p.targetWeightKg - currentWeightKg;
  if ((p.goal === "gain" && left <= 0) || (p.goal === "lose" && left >= 0)) return 0;
  if (Math.abs(t.weeklyChangeKg) < 0.01) return null;
  return Math.ceil(Math.abs(left / t.weeklyChangeKg));
}
