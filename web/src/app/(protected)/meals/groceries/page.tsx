export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Link from "next/link";
import { GroceryChecklist } from "@/components/meals/GroceryChecklist";
import { getGroceryList } from "@/lib/nutrition/grocery-list";
import { PLAN_DAYS } from "@/lib/nutrition/plan-recipe";
import { createClient } from "@/lib/supabase/server";
import { daysAheadString, todayString } from "@/lib/timezone";

export const metadata: Metadata = {
  title: "Groceries",
  description: "What the planned meals still need.",
};

export default async function GroceriesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const today = todayString();
  const list = await getGroceryList(supabase, user.id, {
    start: today,
    end: daysAheadString(PLAN_DAYS - 1),
  });

  return (
    <div className="max-w-2xl">
      <Link
        href="/meals"
        className="inline-flex items-center"
        style={{ minHeight: 44, fontSize: "var(--t-meta)", color: "var(--color-text-muted)" }}
      >
        ← Meals
      </Link>
      <h1
        className="font-heading font-semibold"
        style={{ fontSize: "var(--t-h1)", color: "var(--color-text)" }}
      >
        Groceries
      </h1>
      <p
        className="mt-1"
        style={{
          fontSize: "var(--t-micro)",
          color: "var(--color-text-muted)",
          marginBottom: "var(--space-5)",
        }}
      >
        For the meals planned over the next {PLAN_DAYS} days, minus what the kitchen has
      </p>
      <GroceryChecklist list={list} today={today} />
    </div>
  );
}
