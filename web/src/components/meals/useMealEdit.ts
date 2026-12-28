"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { mutate } from "@/lib/mutate";
import type { MealRowEditFields } from "./MealRows";
import type { MealRow } from "./meals-shared";

const EMPTY: MealRowEditFields = {
  notes: "",
  meal_type: "breakfast",
  calories: "",
  protein_g: "",
  carbs_g: "",
  fat_g: "",
  fiber_g: "",
  sugar_g: "",
};

const str = (n: number | null) => (n != null ? String(n) : "");
const num = (s: string) => (s ? Number(s) : null);

/** Inline editing of one logged meal, shared by Today and Past Meals. */
export function useMealEdit() {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fields, setFields] = useState<MealRowEditFields>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function start(m: MealRow) {
    // Switching rows mid-save would attach this save's outcome to the wrong row.
    if (saving) return;
    setError(null);
    setEditingId(m.id);
    setFields({
      notes: m.notes ?? "",
      meal_type: m.meal_type,
      calories: str(m.calories),
      protein_g: str(m.protein_g),
      carbs_g: str(m.carbs_g),
      fat_g: str(m.fat_g),
      fiber_g: str(m.fiber_g),
      sugar_g: str(m.sugar_g),
    });
  }

  function cancel() {
    setError(null);
    setEditingId(null);
  }

  async function save() {
    if (!editingId || saving) return;
    setSaving(true);
    setError(null);
    const res = await mutate("/api/meals/log", {
      method: "PATCH",
      body: {
        id: editingId,
        notes: fields.notes || null,
        meal_type: fields.meal_type,
        calories: num(fields.calories),
        protein_g: num(fields.protein_g),
        carbs_g: num(fields.carbs_g),
        fat_g: num(fields.fat_g),
        fiber_g: num(fields.fiber_g),
        sugar_g: num(fields.sugar_g),
      },
      failure: "Couldn't save that meal",
    });
    setSaving(false);
    // The form stays open on failure: it holds the only copy of what was typed.
    if (!res.ok) return setError(res.error);
    setEditingId(null);
    router.refresh();
  }

  return { editingId, fields, setFields, saving, error, start, cancel, save };
}
