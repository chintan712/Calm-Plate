// Every request body is checked here before it touches the database or the AI.
import { z } from "zod";
import { MEAL_IDS } from "./meals";
import { isDay } from "./dates";

export const DaySchema = z.string().refine(isDay, "Invalid date");

// Forgiving on purpose: out-of-range or missing numbers are clamped (or set to 0) and long
// text is shortened, instead of rejecting the whole meal. Only a missing name is an error.
const n = (max: number) =>
  z.coerce
    .number()
    .catch(0)
    .transform((v) => Math.round(Math.min(Math.max(Number.isFinite(v) ? v : 0, 0), max) * 10) / 10);

export const FoodItemSchema = z.object({
  name: z.string().trim().min(1, "Each item needs a name").transform((s) => s.slice(0, 80)),
  portion: z.string().trim().default("").catch("").transform((s) => s.slice(0, 160)),
  kcal: n(10000),
  protein: n(1000),
  carbs: n(1500),
  fat: n(1000),
  fiber: n(300),
});
export type FoodItem = z.infer<typeof FoodItemSchema>;

export const NewEntriesSchema = z.object({
  day: DaySchema,
  meal: z.enum(MEAL_IDS),
  source: z.enum(["ai", "cache", "manual"]).default("manual"),
  items: z.array(FoodItemSchema).min(1).max(20),
});

// ~1.4 MB of base64 per photo is far more than a 1024 px JPEG needs.
export const EstimateSchema = z
  .object({
    text: z.string().trim().max(500).default(""),
    images: z.array(z.string().max(1_400_000).regex(/^[A-Za-z0-9+/=]+$/, "Images must be base64 JPEG")).max(6).default([]),
  })
  .refine((v) => v.text.length > 0 || v.images.length > 0, "Describe the food or add a photo");

export const ProfileSchema = z.object({
  name: z.string().trim().max(40).nullable().default(null),
  sex: z.enum(["female", "male"]),
  age: z.coerce.number().int().min(13).max(100),
  heightCm: z.coerce.number().min(120).max(230),
  weightKg: z.coerce.number().min(25).max(300), // current weight
  activity: z.coerce.number().refine((v) => [1.2, 1.375, 1.55, 1.725].includes(v)),
  goal: z.enum(["gain", "lose", "maintain"]),
  targetWeightKg: z.coerce.number().min(25).max(300).nullable().default(null),
  pace: z.enum(["gentle", "steady", "faster"]),
  diet: z.enum(["veg", "nonveg", "vegan"]),
  timezone: z.string().max(64).default("UTC"),
});

export const WeightSchema = z.object({
  day: DaySchema,
  weightKg: z.coerce.number().min(25).max(300),
});
