// The choices each step offers. The ids are what is stored in `profile`.

export const FOCUS_OPTIONS = [
  {
    id: "productivity",
    label: "Productivity & Habits",
    description: "Tasks, habits, daily planning",
  },
  { id: "fitness", label: "Fitness & Nutrition", description: "Workouts, meals, recovery" },
];

export const FITNESS_GOALS = [
  { id: "build_muscle", label: "Build muscle" },
  { id: "lose_weight", label: "Lose weight" },
  { id: "improve_endurance", label: "Improve endurance" },
  { id: "athletic_performance", label: "Athletic performance" },
  { id: "general_fitness", label: "General fitness" },
];

export const FITNESS_LEVELS = [
  { id: "beginner", label: "Beginner", description: "< 1 year" },
  { id: "intermediate", label: "Intermediate", description: "1–3 years" },
  { id: "advanced", label: "Advanced", description: "3+ years" },
];

export const WORKOUT_TYPES = [
  { id: "strength", label: "Strength training" },
  { id: "cardio", label: "Cardio" },
  { id: "hiit", label: "HIIT" },
  { id: "calisthenics", label: "Calisthenics" },
  { id: "yoga", label: "Yoga & Flexibility" },
  { id: "mixed", label: "Mixed" },
];

export const EQUIPMENT_PRESETS = [
  { id: "barbells", label: "Barbells & free weights" },
  { id: "cables", label: "Cables & machines" },
  { id: "bands", label: "Resistance bands" },
  { id: "pullup_bar", label: "Pull-up bar" },
  { id: "cardio_machines", label: "Cardio machines" },
  { id: "bodyweight", label: "Bodyweight only" },
];

export const PRESET_IDS = new Set(EQUIPMENT_PRESETS.map((p) => p.id));

export const SEX_OPTIONS = [
  { id: "male", label: "Male" },
  { id: "female", label: "Female" },
  { id: "prefer_not_to_say", label: "Prefer not to say" },
];

export const INTEGRATION_CARDS = [
  {
    id: "google",
    label: "Google Calendar",
    description: "Daily schedule, meetings, and important emails synced automatically.",
  },
  {
    id: "oura",
    label: "Oura Ring",
    description: "Continuous sleep, recovery, and readiness data.",
  },
  {
    id: "google-health",
    label: "Google Health",
    description: "Workouts, body composition, and activity logged in real time.",
  },
];

export function cmToFtIn(cmStr: string): { ft: string; inches: string } {
  if (!cmStr.trim()) return { ft: "", inches: "" };
  const cm = parseFloat(cmStr);
  if (isNaN(cm) || cm <= 0) return { ft: "", inches: "" };
  const totalInches = cm / 2.54;
  return {
    ft: String(Math.floor(totalInches / 12)),
    inches: String(Math.round(totalInches % 12)),
  };
}

export function ftInToCm(ft: string, inches: string): string {
  const f = parseFloat(ft) || 0;
  const i = parseFloat(inches) || 0;
  if (f === 0 && i === 0) return "";
  return String(Math.round((f * 12 + i) * 2.54));
}

export function getEquipmentLabel(id: string): string {
  return EQUIPMENT_PRESETS.find((p) => p.id === id)?.label ?? id;
}
