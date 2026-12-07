// Rule-based coaching. This replaces an AI "assess my day" call, so it costs nothing.
import { addDays } from "./dates";
import { isOnTarget, onTargetBand, type Diet, type Goal, type Targets, type Totals } from "./nutrition";

export type Insight = {
  score: number; // 1 to 10
  mood: "start" | "building" | "great" | "over";
  headline: string;
  notes: string[];
  suggestion: { text: string; kcal: number; protein: number } | null;
};

type Idea = { text: string; kcal: number; protein: number; diets: Diet[] };

// Quick foods to close a gap. Values are approximate.
const IDEAS: Idea[] = [
  { text: "A glass of milk with a banana", kcal: 255, protein: 9, diets: ["veg", "nonveg"] },
  { text: "Banana and peanut butter shake (soy milk)", kcal: 330, protein: 13, diets: ["vegan"] },
  { text: "A handful of mixed nuts (30 g)", kcal: 175, protein: 5, diets: ["veg", "nonveg", "vegan"] },
  { text: "Bowl of thick curd with honey", kcal: 160, protein: 9, diets: ["veg", "nonveg"] },
  { text: "Paneer tikka, 100 g", kcal: 280, protein: 18, diets: ["veg", "nonveg"] },
  { text: "Roasted chana, 40 g", kcal: 150, protein: 8, diets: ["veg", "nonveg", "vegan"] },
  { text: "Sprouts chaat, 1 bowl", kcal: 140, protein: 9, diets: ["veg", "nonveg", "vegan"] },
  { text: "Tofu bhurji, 150 g tofu", kcal: 220, protein: 18, diets: ["vegan", "veg", "nonveg"] },
  { text: "2 boiled eggs", kcal: 155, protein: 13, diets: ["nonveg"] },
  { text: "Grilled chicken, 100 g", kcal: 165, protein: 31, diets: ["nonveg"] },
  { text: "Peanut butter toast (1 slice, 1 tbsp)", kcal: 180, protein: 7, diets: ["veg", "nonveg", "vegan"] },
  { text: "Greek yogurt, 150 g", kcal: 100, protein: 15, diets: ["veg", "nonveg"] },
  { text: "Fruit bowl (apple + orange)", kcal: 140, protein: 2, diets: ["veg", "nonveg", "vegan"] },
  { text: "Cucumber and carrot sticks with hummus", kcal: 120, protein: 4, diets: ["veg", "nonveg", "vegan"] },
  { text: "Dal soup, 1 bowl", kcal: 150, protein: 9, diets: ["veg", "nonveg", "vegan"] },
];

function pickIdea(goal: Goal, diet: Diet, kcalRoom: number, proteinGap: number): Insight["suggestion"] {
  const room = Math.min(Math.max(kcalRoom, 120), 400); // one snack, not a whole meal
  const fits = IDEAS.filter((i) => i.diets.includes(diet) && i.kcal <= room);
  if (!fits.length) return null;
  // Gaining: favour energy + protein. Losing: favour protein per calorie. Otherwise: closest fit.
  const value = (i: Idea) =>
    goal === "gain"
      ? i.kcal / 40 + (proteinGap > 10 ? i.protein : 0)
      : goal === "lose" || proteinGap > 10
        ? i.protein / i.kcal
        : -Math.abs(room - i.kcal);
  const ranked = fits.sort((a, b) => value(b) - value(a));
  const { text, kcal, protein } = ranked[0];
  return { text, kcal, protein };
}

export function assessDay(goal: Goal, diet: Diet, t: Totals, target: Targets, isToday: boolean, hour: number): Insight {
  const kcalPct = t.kcal / target.kcal;
  const proteinPct = t.protein / target.protein;
  const band = onTargetBand(goal, target.kcal);
  const notes: string[] = [];

  if (t.kcal === 0) {
    return {
      score: 1,
      mood: "start",
      headline: isToday ? "A fresh day. Log your first meal when you’re ready." : "Nothing was logged on this day.",
      notes: [],
      suggestion: null,
    };
  }

  // Score: calories 6 points, protein 3, fibre 1.
  let kcalPts: number;
  if (t.kcal >= band.low && t.kcal <= band.high) kcalPts = 6;
  else if (t.kcal < band.low) kcalPts = 6 * Math.max(0, t.kcal / band.low);
  else kcalPts = Math.max(0, 6 - ((t.kcal - band.high) / target.kcal) * 20);
  const score = Math.max(1, Math.min(10, Math.round(kcalPts + 3 * Math.min(proteinPct, 1) + Math.min(t.fiber / target.fiber, 1))));

  // Notes in plain language.
  if (proteinPct >= 0.9) notes.push("Protein is on track. That’s what turns food into strength.");
  else notes.push(`Protein is at ${Math.round(t.protein)} of ${target.protein} g.`);
  if (t.fiber >= target.fiber * 0.8) notes.push("Good fibre today. Your gut will thank you.");
  else if (!isToday || hour >= 17) notes.push("Fibre is low; add fruit, salad, dal or whole grains.");

  const kcalLeft = target.kcal - t.kcal;
  let headline: string;
  let mood: Insight["mood"];
  if (t.kcal > band.high && goal !== "gain") {
    mood = "over";
    headline =
      goal === "lose"
        ? "A little over today, and that’s okay. One day doesn’t undo a week."
        : "Above your usual today. Tomorrow is a fresh start.";
  } else if (goal === "gain" && t.kcal > band.high) {
    mood = "great";
    headline = "Past your goal today, with plenty of fuel. Keep portions comfortable, not stuffed.";
  } else if (isOnTarget(goal, t.kcal, target.kcal)) {
    mood = "great";
    headline = goal === "gain" ? "Goal reached. Your body has what it needs to grow." : "Right in your target zone. Lovely work.";
  } else {
    mood = "building";
    headline = isToday
      ? `${Math.round(kcalLeft).toLocaleString()} kcal to go. You’re ${Math.round(kcalPct * 100)}% of the way there.`
      : `Ended at ${Math.round(kcalPct * 100)}% of the goal.`;
  }

  const roomForSnack = goal === "lose" ? Math.min(kcalLeft, 250) : kcalLeft;
  const suggestion =
    isToday && kcalLeft > 100 && mood !== "over" ? pickIdea(goal, diet, roomForSnack, target.protein - t.protein) : null;

  return { score, mood, headline, notes, suggestion };
}

/** Consecutive days with at least one entry, ending today (or yesterday, so it doesn't reset at breakfast). */
export function currentStreak(loggedDays: Set<string>, today: string): number {
  let d = loggedDays.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (loggedDays.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export function bestStreak(loggedDays: string[]): number {
  const sorted = [...loggedDays].sort();
  let best = 0,
    run = 0,
    prev = "";
  for (const d of sorted) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export type Badge = { id: string; label: string; earned: boolean; hint: string };

export function badges(opts: { best: number; daysOnTarget: number; proteinDays: number; weighIns: number; totalDays: number }): Badge[] {
  return [
    { id: "first", label: "First plate", earned: opts.totalDays >= 1, hint: "Log your first meal" },
    { id: "s3", label: "3-day streak", earned: opts.best >= 3, hint: "Log 3 days in a row" },
    { id: "s7", label: "One calm week", earned: opts.best >= 7, hint: "Log 7 days in a row" },
    { id: "s30", label: "Habit formed", earned: opts.best >= 30, hint: "Log 30 days in a row" },
    { id: "t5", label: "In the zone ×5", earned: opts.daysOnTarget >= 5, hint: "Hit your calorie zone on 5 days" },
    { id: "p5", label: "Protein pro", earned: opts.proteinDays >= 5, hint: "Reach your protein goal on 5 days" },
    { id: "w4", label: "Steady check-ins", earned: opts.weighIns >= 4, hint: "Log your weight 4 times" },
  ];
}

const LINES: Record<Goal, string[]> = {
  gain: [
    "Small, regular meals add up. Every bite today is building tomorrow.",
    "Gaining is patient work. You’re giving your body something to build with.",
    "Add a little ghee, a handful of nuts, a glass of milk. Easy wins.",
    "Strength grows quietly. Keep showing up for your plate.",
  ],
  lose: [
    "Slow and kind beats fast and harsh. You’re doing it the lasting way.",
    "Fill half your plate with vegetables and let the rest follow.",
    "A walk after meals is a gentle, powerful habit.",
    "Progress isn’t a straight line. Trust the weekly trend, not one morning.",
  ],
  maintain: [
    "Balance is a skill, and you’re practising it every day.",
    "Steady meals, steady energy, steady you.",
    "Listening to hunger and fullness is the whole game.",
  ],
};

/** A gentle line that changes daily but stays the same all day. */
export function dailyLine(goal: Goal, day: string) {
  const list = LINES[goal];
  const seed = [...day].reduce((a, c) => a + c.charCodeAt(0), 0);
  return list[seed % list.length];
}
