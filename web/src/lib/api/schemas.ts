import { z } from "zod";
import { parseLogDate } from "@/lib/log-date";
import { MEAL_ORIGINS } from "@/lib/nutrition/origin";
import { todayString } from "@/lib/timezone";
import type { BacklogStatus, MediaType } from "@/lib/types";

/** zod 4 refuses an object that lacks a bare `z.unknown()` key. This one may be left out. */
export const optionalUnknown = z.unknown().optional();

/** Fields that several routes accept. Messages are what the app shows under the form. */

export const id = (field = "id") =>
  z.string({ error: `${field} is required` }).min(1, `${field} is required`);

export const mealType = z.enum(["breakfast", "lunch", "dinner", "snack"], {
  error: "meal_type must be breakfast, lunch, dinner, or snack",
});

/** Text the user may leave out. Blank counts as left out. */
export const optionalText = z
  .string()
  .nullish()
  .transform((s) => s?.trim() || null);

/** A macro as typed or estimated. */
export const amount = z.number().nullish();

export const origin = z
  .enum(MEAL_ORIGINS, { error: `origin must be one of ${MEAL_ORIGINS.join(", ")}` })
  .nullish();

/** A calendar day. The database would refuse "2026-02-30" with a 500. */
export const day = (field: string) =>
  z.iso.date({ error: `${field} must be a real day as YYYY-MM-DD` });

/** The day something was eaten or measured: today unless given, and never in the future. */
export const logDate = optionalUnknown.transform((value, ctx) => {
  const parsed = parseLogDate(value, todayString());
  if (parsed.ok) return parsed.date;
  ctx.addIssue({ code: "custom", message: parsed.error });
  return z.NEVER;
});

/** A 1–10 effort score. */
export const effort = (field: string) => {
  const error = `${field} must be between 1 and 10`;
  return z.number({ error }).min(1, error).max(10, error).nullish();
};

/**
 * A kitchen item, as typed. Everything but the name may be blank; lib/nutrition/inventory.ts
 * turns blanks into nulls and checks the values.
 */
export const inventoryItem = z.object({
  name: z.string({ error: "An inventory item needs a name" }),
  quantity: z.union([z.number(), z.string()]).nullish(),
  unit: z.string().nullish(),
  location: z.string().optional(),
  category: z.string().nullish(),
  added_date: z.string().nullish(),
  expires_on: z.union([z.literal(""), day("expires_on")]).nullish(),
  notes: z.string().nullish(),
  fdc_id: z.number().int().nullish(),
  packaged_food_id: z.string().nullish(),
  metadata: z.record(z.string(), z.unknown()).nullish(),
});

export const MEDIA_TYPES = ["game", "show", "movie", "book"] as const satisfies MediaType[];
export const BACKLOG_STATUSES = [
  "backlog",
  "active",
  "paused",
  "finished",
  "dropped",
] as const satisfies BacklogStatus[];

const RATING = "rating must be 0–10";
export const rating = z.number({ error: RATING }).min(0, RATING).max(10, RATING).nullish();

/** A date field that a form or a lookup may send blank. */
export const optionalDay = (field: string) =>
  z.preprocess((v) => (v === "" ? null : v), day(field).nullish());
