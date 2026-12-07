export const MEALS = [
  { id: "breakfast", label: "Breakfast" },
  { id: "snack_am", label: "Morning snack" },
  { id: "lunch", label: "Lunch" },
  { id: "snack_pm", label: "Evening snack" },
  { id: "dinner", label: "Dinner" },
  { id: "other", label: "Other" },
] as const;

export type MealId = (typeof MEALS)[number]["id"];
export const MEAL_IDS = MEALS.map((m) => m.id) as [MealId, ...MealId[]];

export const mealLabel = (id: string) => MEALS.find((m) => m.id === id)?.label ?? "Other";

/** Sensible default meal for the time of day. */
export function mealForHour(h: number): MealId {
  if (h < 10) return "breakfast";
  if (h < 12) return "snack_am";
  if (h < 15) return "lunch";
  if (h < 19) return "snack_pm";
  return "dinner";
}
