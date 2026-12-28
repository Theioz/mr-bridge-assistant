/** The meal someone is probably eating at this hour (0 to 23). */
export function mealTypeAt(hour: number): "breakfast" | "lunch" | "dinner" | "snack" {
  if (hour < 4) return "snack";
  if (hour < 11) return "breakfast";
  if (hour < 15) return "lunch";
  if (hour < 21) return "dinner";
  return "snack";
}
