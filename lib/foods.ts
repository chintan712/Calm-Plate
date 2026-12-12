// Each user's own food list: foods stored per unit ("1 roti", "1 cup milk"), learned from what
// they log. A typed dish made only of known foods is worked out here (e.g. "2 rotis" = 2 x roti),
// with no AI call. Pure functions: no database, safe to import types from the browser.
import type { Ingredient } from "./validate";

export const UNITS = ["piece", "cup", "glass", "bowl", "plate", "slice", "tsp", "tbsp", "g", "ml", "serving"] as const;
export type Unit = (typeof UNITS)[number];

export type Nutrients = { kcal: number; protein: number; carbs: number; fat: number; fiber: number };
/** One saved food: nutrients for exactly 1 unit. uses: how many saved meals included it. */
export type UserFood = Nutrients & { key: string; name: string; unit: Unit; uses?: number };
/** A dish ready for review: totals plus the ingredients they came from. */
export type DishItem = Nutrients & { name: string; portion: string; ingredients: Ingredient[]; mine?: boolean };

const MAX_DISHES = 20; // matches the 20-item cap on saved entries

/** The user's dishes: one per non-empty line, trimmed. */
export function dishLines(text: string) {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, MAX_DISHES);
}

/* ---------- names and amounts ---------- */

const UNIT_WORDS: Record<string, Unit> = {
  piece: "piece", pieces: "piece", pc: "piece", pcs: "piece",
  cup: "cup", cups: "cup", mug: "cup", mugs: "cup",
  glass: "glass", glasses: "glass",
  bowl: "bowl", bowls: "bowl", katori: "bowl", katoris: "bowl",
  plate: "plate", plates: "plate",
  slice: "slice", slices: "slice",
  tsp: "tsp", teaspoon: "tsp", teaspoons: "tsp",
  tbsp: "tbsp", tablespoon: "tbsp", tablespoons: "tbsp",
  g: "g", gm: "g", gms: "g", gram: "g", grams: "g",
  ml: "ml",
  serving: "serving", servings: "serving",
};
const NUM_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, half: 0.5, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};
const FRACTIONS: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75 };
// Size words change the amount in ways we can't scale safely, so such parts go to the AI.
const SIZES = new Set(["small", "medium", "large", "big", "mini", "heaped", "full", "extra"]);

/** "Rotis" and "roti" are the same food. Simple English plurals only, applied the same way on both sides. */
function singular(w: string) {
  if (w.length <= 3) return w;
  if (w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (/(ch|sh|x|o)es$/.test(w)) return w.slice(0, -2);
  if (w.endsWith("s") && !/(ss|us)$/.test(w)) return w.slice(0, -1);
  return w;
}

// Same food, different names: matched as one.
const ALIASES: Record<string, string> = {
  chapati: "roti", chapatti: "roti", phulka: "roti", fulka: "roti",
  dahi: "curd", yogurt: "curd", yoghurt: "curd",
  chaas: "buttermilk", chhaas: "buttermilk",
  daal: "dal", dhal: "dal",
};

/** Normalised food name used for matching: lowercase letters, single spaces, singular words. */
export function foodKey(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const s = singular(w);
      return ALIASES[s] ?? s;
    })
    .join(" ");
}

type Part = { qty: number; unit: Unit | null; key: string };

/** "2 rotis", "a cup of milk", "100g rice", "dal" → amount, unit and food. Null if it can't be read safely. */
function parsePart(text: string): Part | null {
  const words = text
    .toLowerCase()
    .replace(/(\d)([a-z])/g, "$1 $2")
    .replace(/[^a-z0-9./½¼¾\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  let qty: number | null = null;
  let unit: Unit | null = null;
  let w = words.shift();
  if (w && /^\d+(\.\d+)?$/.test(w)) qty = Number(w);
  else if (w && /^\d+\/\d+$/.test(w)) {
    const [a, b] = w.split("/").map(Number);
    qty = b ? a / b : null;
  } else if (w && w in FRACTIONS) qty = FRACTIONS[w];
  else if (w && w in NUM_WORDS) {
    qty = NUM_WORDS[w];
    if (w === "half" && (words[0] === "a" || words[0] === "an")) words.shift(); // "half a cup"
  } else if (w) words.unshift(w);
  w = words.shift();
  if (w && w in UNIT_WORDS) unit = UNIT_WORDS[w];
  else if (w) words.unshift(w);
  if (words[0] === "of") words.shift();
  if (words.some((x) => SIZES.has(x) || /\d/.test(x))) return null;
  const key = foodKey(words.join(" "));
  if (!key || qty === 0) return null;
  return { qty: qty ?? 1, unit, key };
}

const splitParts = (line: string) =>
  line
    .split(/,|\+|&|\band\b|\bwith\b/i)
    .map((s) => s.trim())
    .filter(Boolean);

/* ---------- working out a dish from saved foods ---------- */

export type FoodIndex = Map<string, UserFood[]>;

export function indexFoods(foods: UserFood[]): FoodIndex {
  const index: FoodIndex = new Map();
  for (const f of foods) index.set(f.key, [...(index.get(f.key) ?? []), f]);
  return index;
}

function lookup(p: Part, index: FoodIndex): UserFood | null {
  const list = index.get(p.key);
  if (!list) return null;
  if (p.unit) return list.find((f) => f.unit === p.unit) ?? null;
  // No unit typed ("2 rotis", "dal"): pieces first, else the only unit we know, else a serving.
  return list.find((f) => f.unit === "piece") ?? (list.length === 1 ? list[0] : list.find((f) => f.unit === "serving")) ?? null;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function sumNutrients(list: Nutrients[]): Nutrients {
  const t = list.reduce(
    (a, i) => ({ kcal: a.kcal + i.kcal, protein: a.protein + i.protein, carbs: a.carbs + i.carbs, fat: a.fat + i.fat, fiber: a.fiber + i.fiber }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 },
  );
  return { kcal: Math.round(t.kcal), protein: r1(t.protein), carbs: r1(t.carbs), fat: r1(t.fat), fiber: r1(t.fiber) };
}

const fmtQty = (q: number) => String(Math.round(q * 100) / 100);
const NO_PLURAL = new Set<Unit>(["g", "ml", "tsp", "tbsp"]);

/** "2 roti", "1 cup milk", "200 g rice", "milk with bread". */
export function describe(i: Pick<Ingredient, "food" | "qty" | "unit">) {
  if (i.unit === "piece") return `${fmtQty(i.qty)} ${i.food}`;
  if (i.unit === "serving") return i.qty === 1 ? i.food : `${fmtQty(i.qty)} servings ${i.food}`;
  const unit = i.qty > 1 && !NO_PLURAL.has(i.unit) ? (i.unit === "glass" ? "glasses" : `${i.unit}s`) : i.unit;
  return `${fmtQty(i.qty)} ${unit} ${i.food}`;
}

const dishName = (line: string) => (line.charAt(0).toUpperCase() + line.slice(1)).slice(0, 80);

/** The whole line from saved foods, or null if any part is unknown (then the AI handles it). */
export function resolveLine(line: string, index: FoodIndex): DishItem | null {
  if (!index.size) return null;
  // A saved dish name ("milk with bread" logged by hand) wins over splitting it into parts.
  const whole = parsePart(line);
  const parts = whole && lookup(whole, index) ? [whole] : splitParts(line).map(parsePart);
  if (!parts.length) return null;
  const ingredients: Ingredient[] = [];
  for (const p of parts) {
    const f = p && lookup(p, index);
    if (!p || !f) return null;
    ingredients.push({
      food: f.name,
      qty: p.qty,
      unit: f.unit,
      kcal: r1(f.kcal * p.qty),
      protein: r1(f.protein * p.qty),
      carbs: r1(f.carbs * p.qty),
      fat: r1(f.fat * p.qty),
      fiber: r1(f.fiber * p.qty),
    });
  }
  return { name: dishName(line), portion: ingredients.map(describe).join(", "), ...sumNutrients(ingredients), ingredients, mine: true };
}

/** Food names a line could need (the whole line, and each part), for looking up foods not in the cache. */
export function lineFoodKeys(line: string): string[] {
  const keys = [parsePart(line), ...splitParts(line).map(parsePart)].flatMap((p) => (p ? [p.key] : []));
  return [...new Set(keys)];
}

/** Saved foods whose names appear in the text: sent to the AI so its numbers match the user's own. */
export function relevantFoods(text: string, foods: UserFood[], max = 40): UserFood[] {
  const hay = ` ${foodKey(text)} `;
  return foods.filter((f) => hay.includes(` ${f.key} `)).slice(0, max);
}

/** What one unit of a logged ingredient contains, for learning. Null if the amount is unusable. */
export function perUnit(i: Ingredient): UserFood | null {
  const key = foodKey(i.food);
  if (!key || !(i.qty > 0)) return null;
  return {
    key,
    name: i.food.toLowerCase().trim().slice(0, 60),
    unit: i.unit,
    kcal: r3(i.kcal / i.qty),
    protein: r3(i.protein / i.qty),
    carbs: r3(i.carbs / i.qty),
    fat: r3(i.fat / i.qty),
    fiber: r3(i.fiber / i.qty),
  };
}
