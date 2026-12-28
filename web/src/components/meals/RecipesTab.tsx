"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import { mutate } from "@/lib/mutate";
import { InlineError } from "@/components/ui/inline-error";
import { IngredientList } from "./IngredientList";
import { PortionScaler, batchOf } from "./PortionScaler";
import { PlanRecipeForm } from "./PlanRecipeForm";
import {
  MEAL_TYPES,
  ctaStyle,
  ghostStyle,
  inputStyle,
  type MealType,
  type PlanSlot,
  type RecipeRow,
} from "./meals-shared";

// ─── Recipes Tab ──────────────────────────────────────────────────────────────

export function RecipesTab({
  recipes,
  planDays,
  planSlots,
}: {
  recipes: RecipeRow[];
  planDays: string[];
  planSlots: PlanSlot[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  // Display-only batch size for the expanded recipe; cleared whenever another one opens.
  const [makes, setMakes] = useState<number | null>(null);
  const [useRecipeId, setUseRecipeId] = useState<string | null>(null);
  const [useRecipeMealType, setUseRecipeMealType] = useState<MealType>("lunch");
  const [planningId, setPlanningId] = useState<string | null>(null);
  const [planned, setPlanned] = useState<{ id: string; message: string } | null>(null);
  const [logging, setLogging] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);

  const q = query.toLowerCase();
  const filtered = q
    ? recipes.filter((r) => {
        const haystack = [r.name, r.cuisine, ...(r.tags ?? []), r.ingredients ?? ""]
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      })
    : recipes;

  async function handleUseRecipe(recipeId: string) {
    const recipe = recipes.find((r) => r.id === recipeId);
    setLogging(true);
    setLogError(null);
    const res = await mutate("/api/meals/log", {
      method: "POST",
      body: {
        meal_type: useRecipeMealType,
        recipe_id: recipeId,
        notes: recipe?.name ?? null,
      },
      failure: "Couldn't log that recipe",
    });
    setLogging(false);
    if (!res.ok) return setLogError(res.error);
    setUseRecipeId(null);
    router.refresh();
  }

  return (
    <div className="flex flex-col" style={{ gap: "var(--space-5)" }}>
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search recipes, ingredients, tags…"
        style={inputStyle}
      />

      {filtered.length === 0 ? (
        <p
          style={{
            fontSize: "var(--t-body)",
            color: "var(--color-text-faint)",
            paddingTop: "var(--space-4)",
          }}
        >
          {recipes.length === 0 ? "No saved recipes yet." : "No recipes match your search."}
        </p>
      ) : (
        <div>
          {filtered.map((r, i) => {
            const isExpanded = expandedId === r.id;
            const isUsing = useRecipeId === r.id;
            return (
              <div
                key={r.id}
                className="card-lift"
                style={{
                  borderTop: i > 0 ? "1px solid var(--rule-soft)" : "none",
                  borderRadius: "var(--r-1)",
                  transition: "background var(--motion-fast) var(--ease-out-quart)",
                }}
              >
                <button
                  onClick={() => {
                    setExpandedId(isExpanded ? null : r.id);
                    setMakes(null);
                    setPlanningId(null);
                    setPlanned(null);
                  }}
                  className="w-full text-left flex items-start justify-between"
                  style={{
                    gap: "var(--space-3)",
                    padding: "var(--space-3) 0",
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p
                      style={{
                        fontSize: "var(--t-body)",
                        fontWeight: 600,
                        color: "var(--color-text)",
                      }}
                    >
                      {r.name}
                    </p>
                    {r.cuisine && (
                      <p
                        style={{
                          fontSize: "var(--t-micro)",
                          color: "var(--color-text-muted)",
                          marginTop: 2,
                        }}
                      >
                        {r.cuisine}
                      </p>
                    )}
                    {r.tags && r.tags.length > 0 && (
                      <div
                        className="flex flex-wrap"
                        style={{ gap: "var(--space-1)", marginTop: "var(--space-2)" }}
                      >
                        {r.tags.map((tag) => (
                          <span
                            key={tag}
                            style={{
                              fontSize: "var(--t-micro)",
                              color: "var(--color-text-muted)",
                              border: "1px solid var(--rule-soft)",
                              borderRadius: "var(--r-1)",
                              padding: "2px var(--space-2)",
                            }}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  {isExpanded ? (
                    <ChevronUp
                      size={15}
                      style={{
                        color: "var(--color-text-faint)",
                        flexShrink: 0,
                        marginTop: "var(--space-1)",
                      }}
                    />
                  ) : (
                    <ChevronDown
                      size={15}
                      style={{
                        color: "var(--color-text-faint)",
                        flexShrink: 0,
                        marginTop: "var(--space-1)",
                      }}
                    />
                  )}
                </button>

                {isExpanded && (
                  <div
                    style={{
                      padding: "var(--space-3) 0 var(--space-4)",
                      borderTop: "1px solid var(--rule-soft)",
                    }}
                  >
                    {r.ingredients && (
                      <div style={{ marginBottom: "var(--space-3)" }}>
                        {r.ingredients_json?.length ? (
                          <PortionScaler
                            key={r.id}
                            base={batchOf(r.typical_portions)}
                            value={makes ?? batchOf(r.typical_portions)}
                            onChange={setMakes}
                          />
                        ) : null}
                        <IngredientList
                          items={r.ingredients_json}
                          text={r.ingredients}
                          tone="muted"
                          basePortions={batchOf(r.typical_portions)}
                          portions={makes ?? undefined}
                        />
                      </div>
                    )}

                    {r.instructions && (
                      <div style={{ marginBottom: "var(--space-3)" }}>
                        <p
                          style={{
                            fontSize: "var(--t-micro)",
                            fontWeight: 600,
                            color: "var(--color-text-muted)",
                            textTransform: "uppercase",
                            letterSpacing: "0.04em",
                            marginBottom: "var(--space-1)",
                          }}
                        >
                          How to make it
                        </p>
                        <p
                          style={{
                            fontSize: "var(--t-meta)",
                            color: "var(--color-text)",
                            lineHeight: 1.6,
                            whiteSpace: "pre-line",
                          }}
                        >
                          {r.instructions}
                        </p>
                      </div>
                    )}

                    {isUsing ? (
                      <div
                        className="flex items-center flex-wrap"
                        style={{ gap: "var(--space-2)" }}
                      >
                        <select
                          aria-label="Meal type"
                          value={useRecipeMealType}
                          onChange={(e) => setUseRecipeMealType(e.target.value as MealType)}
                          style={{ ...inputStyle, width: "auto", minWidth: 110 }}
                        >
                          {MEAL_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t.charAt(0).toUpperCase() + t.slice(1)}
                            </option>
                          ))}
                        </select>
                        <button
                          onClick={() => handleUseRecipe(r.id)}
                          disabled={logging}
                          className="flex items-center transition-opacity active:opacity-70 disabled:opacity-40"
                          style={{ ...ctaStyle, gap: "var(--space-1)" }}
                        >
                          {logging ? <Loader2 size={14} className="animate-spin" /> : "Log"}
                        </button>
                        <button
                          onClick={() => {
                            setUseRecipeId(null);
                            setLogError(null);
                          }}
                          style={{
                            fontSize: "var(--t-micro)",
                            color: "var(--color-text-muted)",
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            padding: "var(--space-1) var(--space-2)",
                          }}
                        >
                          Cancel
                        </button>
                        <InlineError message={logError} style={{ flexBasis: "100%" }} />
                      </div>
                    ) : planningId === r.id ? (
                      <PlanRecipeForm
                        recipeId={r.id}
                        days={planDays}
                        slots={planSlots}
                        onPlanned={(message) => {
                          setPlanningId(null);
                          setPlanned({ id: r.id, message });
                        }}
                        onCancel={() => setPlanningId(null)}
                      />
                    ) : (
                      <div
                        className="flex items-center flex-wrap"
                        style={{ gap: "var(--space-2)" }}
                      >
                        <button
                          onClick={() => {
                            setUseRecipeId(r.id);
                            setLogError(null);
                          }}
                          className="transition-opacity active:opacity-70"
                          style={{ ...ctaStyle, minHeight: 44 }}
                        >
                          Use this recipe
                        </button>
                        <button
                          onClick={() => {
                            setPlanningId(r.id);
                            setPlanned(null);
                          }}
                          style={{ ...ghostStyle, minHeight: 44 }}
                        >
                          Plan it
                        </button>
                        {planned?.id === r.id && (
                          <span
                            role="status"
                            style={{
                              fontSize: "var(--t-micro)",
                              color: "var(--color-text-muted)",
                            }}
                          >
                            {planned.message}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
