// Diet plan built on the server from templates, with no AI call.
// Each meal slot gets a share of the daily calories; each option shows how much
// bigger or smaller than its listed portion to make it so it fits.
import type { Diet } from "./nutrition";

type Option = { name: string; detail: string; kcal: number; protein: number };
type Slot = { id: string; label: string; time: string; share: number; options: Record<Diet, Option[]> };

const SLOTS: Slot[] = [
  {
    id: "breakfast",
    label: "Breakfast",
    time: "8:30 am",
    share: 0.24,
    options: {
      veg: [
        { name: "Vegetable poha with peanuts", detail: "1½ cups poha + 1 glass milk", kcal: 460, protein: 15 },
        { name: "Paneer paratha", detail: "2 small parathas + ½ bowl curd", kcal: 520, protein: 20 },
        { name: "Besan chilla", detail: "2 chillas with paneer filling + mint chutney", kcal: 420, protein: 22 },
      ],
      nonveg: [
        { name: "Masala omelette & toast", detail: "2-egg omelette + 2 slices toast + fruit", kcal: 450, protein: 22 },
        { name: "Idli sambar", detail: "3 idli + 1 bowl sambar + 2 boiled eggs", kcal: 480, protein: 24 },
        { name: "Oats in milk", detail: "½ cup oats in milk + nuts + banana", kcal: 440, protein: 16 },
      ],
      vegan: [
        { name: "Tofu scramble wrap", detail: "120 g tofu + vegetables in 1 whole-wheat roti", kcal: 400, protein: 22 },
        { name: "Oats in soy milk", detail: "½ cup oats + soy milk + peanut butter + banana", kcal: 480, protein: 18 },
        { name: "Moong dal chilla", detail: "2 chillas + green chutney", kcal: 380, protein: 18 },
      ],
    },
  },
  {
    id: "snack_am",
    label: "Morning snack",
    time: "11:00 am",
    share: 0.1,
    options: {
      veg: [
        { name: "Fruit + roasted chana", detail: "1 apple or banana + 30 g chana", kcal: 210, protein: 7 },
        { name: "Buttermilk + nuts", detail: "1 glass chaas + 15 almonds", kcal: 200, protein: 8 },
      ],
      nonveg: [
        { name: "Greek yogurt + fruit", detail: "150 g yogurt + berries", kcal: 180, protein: 15 },
        { name: "Fruit + roasted chana", detail: "1 apple + 30 g chana", kcal: 210, protein: 7 },
      ],
      vegan: [
        { name: "Fruit + trail mix", detail: "1 banana + 25 g nuts and seeds", kcal: 250, protein: 6 },
        { name: "Sprouts chaat", detail: "1 bowl moong sprouts with lemon", kcal: 150, protein: 10 },
      ],
    },
  },
  {
    id: "lunch",
    label: "Lunch",
    time: "1:30 pm",
    share: 0.3,
    options: {
      veg: [
        { name: "Roti, dal, paneer sabzi", detail: "2 rotis + 1 bowl dal + ¾ bowl paneer sabzi + curd + salad", kcal: 670, protein: 31 },
        { name: "Rajma chawal", detail: "1 cup rice + 1 bowl rajma + salad + raita", kcal: 600, protein: 22 },
        { name: "Chole with roti", detail: "2 rotis + 1 bowl chole + cucumber salad", kcal: 580, protein: 20 },
      ],
      nonveg: [
        { name: "Chicken curry & rice", detail: "1 cup rice + 120 g chicken curry + salad", kcal: 620, protein: 36 },
        { name: "Fish, roti and sabzi", detail: "2 rotis + 120 g grilled fish + 1 bowl sabzi", kcal: 560, protein: 34 },
        { name: "Roti, dal, egg bhurji", detail: "2 rotis + 1 bowl dal + 2-egg bhurji", kcal: 600, protein: 30 },
      ],
      vegan: [
        { name: "Roti, dal, tofu sabzi", detail: "2 rotis + 1 bowl dal + 100 g tofu sabzi + salad", kcal: 620, protein: 30 },
        { name: "Rajma chawal", detail: "1 cup rice + 1 bowl rajma + salad", kcal: 560, protein: 20 },
        { name: "Soya chunk pulao", detail: "1½ cups pulao with 40 g soya chunks", kcal: 540, protein: 28 },
      ],
    },
  },
  {
    id: "snack_pm",
    label: "Evening snack",
    time: "5:00 pm",
    share: 0.12,
    options: {
      veg: [
        { name: "Banana shake", detail: "200 ml milk + 1 banana + 2 tsp peanut butter", kcal: 300, protein: 11 },
        { name: "Paneer sandwich", detail: "2 slices brown bread + 50 g paneer", kcal: 290, protein: 15 },
      ],
      nonveg: [
        { name: "Boiled eggs + fruit", detail: "2 eggs + 1 orange", kcal: 220, protein: 13 },
        { name: "Banana shake", detail: "200 ml milk + 1 banana + 2 tsp peanut butter", kcal: 300, protein: 11 },
      ],
      vegan: [
        { name: "Roasted makhana + chikki", detail: "1 cup makhana + 1 peanut chikki", kcal: 230, protein: 7 },
        { name: "Hummus & veggie sticks", detail: "4 tbsp hummus + carrot, cucumber", kcal: 200, protein: 7 },
      ],
    },
  },
  {
    id: "dinner",
    label: "Dinner",
    time: "8:00 pm",
    share: 0.24,
    options: {
      veg: [
        { name: "Veg khichdi", detail: "1½ cups khichdi + 1 tsp ghee + curd", kcal: 480, protein: 18 },
        { name: "Palak paneer & roti", detail: "2 rotis + 1 bowl palak paneer", kcal: 520, protein: 22 },
        { name: "Veg pulao & raita", detail: "1½ cups pulao + 1 bowl raita", kcal: 470, protein: 13 },
      ],
      nonveg: [
        { name: "Grilled chicken & veg", detail: "150 g chicken + sautéed vegetables + 1 roti", kcal: 480, protein: 45 },
        { name: "Egg curry & rice", detail: "2-egg curry + 1 cup rice", kcal: 500, protein: 20 },
        { name: "Veg khichdi", detail: "1½ cups khichdi + curd", kcal: 450, protein: 17 },
      ],
      vegan: [
        { name: "Chana masala & roti", detail: "2 rotis + 1 bowl chana masala", kcal: 500, protein: 18 },
        { name: "Tofu stir-fry & rice", detail: "120 g tofu + vegetables + 1 cup rice", kcal: 480, protein: 24 },
        { name: "Dal khichdi", detail: "1½ cups khichdi + salad", kcal: 420, protein: 15 },
      ],
    },
  },
];

export type PlannedOption = Option & { factor: number; scaledKcal: number; scaledProtein: number };
export type PlannedSlot = { id: string; label: string; time: string; kcal: number; options: PlannedOption[] };

const quarter = (n: number) => Math.min(2, Math.max(0.5, Math.round(n * 4) / 4));

export function buildPlan(diet: Diet, dailyKcal: number): PlannedSlot[] {
  return SLOTS.map((s) => {
    const kcal = Math.round((dailyKcal * s.share) / 10) * 10;
    return {
      id: s.id,
      label: s.label,
      time: s.time,
      kcal,
      options: s.options[diet].map((o) => {
        const factor = quarter(kcal / o.kcal);
        return { ...o, factor, scaledKcal: Math.round(o.kcal * factor), scaledProtein: Math.round(o.protein * factor) };
      }),
    };
  });
}

const FRACTION: Record<string, string> = { "0.5": "½", "0.75": "¾", "1.25": "1¼", "1.5": "1½", "1.75": "1¾", "2": "2" };

export const portionLabel = (f: number) =>
  f === 1 ? "Portion as listed" : `${FRACTION[String(f)] ?? f}× the listed portion`;
