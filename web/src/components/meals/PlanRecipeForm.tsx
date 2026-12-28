"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { InlineError } from "@/components/ui/inline-error";
import { mutate } from "@/lib/mutate";
import {
  MEAL_TYPES,
  ctaStyle,
  fmtMealDate,
  ghostStyle,
  inputStyle,
  type MealType,
  type PlanSlot,
} from "./meals-shared";

/** Put a recipe on a day and meal, naming the plan it would replace before it does. */
export function PlanRecipeForm({
  recipeId,
  days,
  slots,
  onPlanned,
  onCancel,
}: {
  recipeId: string;
  /** Today first. */
  days: string[];
  slots: PlanSlot[];
  onPlanned: (message: string) => void;
  onCancel: () => void;
}) {
  const router = useRouter();
  const [date, setDate] = useState(days[0]);
  const [mealType, setMealType] = useState<MealType>("dinner");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const held = slots.find((s) => s.date === date && s.meal_type === mealType);
  const eaten = held?.status === "eaten";
  const dayName = (d: string) =>
    d === days[0] ? "Today" : d === days[1] ? "Tomorrow" : fmtMealDate(d);

  async function save() {
    setSaving(true);
    setError(null);
    const res = await mutate("/api/meal-plan", {
      method: "POST",
      body: { recipe_id: recipeId, date, meal_type: mealType, replaces: held?.id },
      failure: "Couldn't plan that recipe",
    });
    setSaving(false);
    if (!res.ok) return setError(res.error);
    onPlanned(`Planned: ${dayName(date)}, ${mealType}.`);
    router.refresh();
  }

  const selectStyle = { ...inputStyle, width: "auto", minWidth: 110, minHeight: 44 };

  return (
    <div className="flex items-center flex-wrap" style={{ gap: "var(--space-2)" }}>
      <select
        aria-label="Plan for day"
        value={date}
        onChange={(e) => setDate(e.target.value)}
        style={selectStyle}
      >
        {days.map((d) => (
          <option key={d} value={d}>
            {dayName(d)}
          </option>
        ))}
      </select>
      <select
        aria-label="Plan for meal"
        value={mealType}
        onChange={(e) => setMealType(e.target.value as MealType)}
        style={selectStyle}
      >
        {MEAL_TYPES.map((t) => (
          <option key={t} value={t}>
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={save}
        disabled={saving || eaten}
        className="transition-opacity active:opacity-70 disabled:opacity-40"
        style={{ ...ctaStyle, minHeight: 44 }}
      >
        {saving ? <Loader2 size={14} className="animate-spin" /> : held ? "Replace" : "Save plan"}
      </button>
      <button type="button" onClick={onCancel} style={{ ...ghostStyle, minHeight: 44 }}>
        Cancel
      </button>
      {held && (
        <p
          role="status"
          style={{
            flexBasis: "100%",
            margin: 0,
            fontSize: "var(--t-micro)",
            color: "var(--color-text-muted)",
          }}
        >
          {eaten
            ? `${held.name} was already eaten then. Pick another day or meal.`
            : `This replaces ${held.name}.`}
        </p>
      )}
      <InlineError message={error} style={{ flexBasis: "100%" }} />
    </div>
  );
}
