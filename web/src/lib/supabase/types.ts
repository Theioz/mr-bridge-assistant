import type { SupabaseClient as BaseClient } from "@supabase/supabase-js";
import type { Database as Generated } from "./database.types";
import type { JournalResponses, RecipeIngredient, RecipeStep, WorkoutExercise } from "../types";

/**
 * The generated schema types, plus what the app stores in its JSON columns.
 *
 * `database.types.ts` comes from the migrations (`npm run types`), so a query naming a column that
 * does not exist fails to compile. Postgres only knows a jsonb column is "json"; its shape is a
 * promise the app makes, and these are the promises. Nothing checks them at runtime.
 */
type GeneratedTables = Generated["public"]["Tables"];
type Metadata = Record<string, unknown>;

interface JsonColumns {
  // The only nullable metadata column; every other one is NOT NULL DEFAULT '{}'.
  backlog_items: { metadata: Metadata | null };
  inventory_items: { metadata: Metadata & { grams_per_unit?: number | null } };
  journal_entries: { responses: JournalResponses };
  recipes: { ingredients_json: RecipeIngredient[] | null; steps_json: RecipeStep[] | null };
  workout_plans: {
    warmup: WorkoutExercise[];
    workout: WorkoutExercise[];
    cooldown: WorkoutExercise[];
  };
  workout_sessions: { metadata: Metadata & { hr_zones?: string | null } };
}

type Shape<T, Columns> = {
  [C in keyof Columns]: T extends keyof JsonColumns
    ? C extends keyof JsonColumns[T]
      ? JsonColumns[T][C]
      : C extends "metadata"
        ? Metadata
        : Columns[C]
    : C extends "metadata"
      ? Metadata
      : Columns[C];
};

type Tables = {
  [T in keyof GeneratedTables]: {
    Row: Shape<T, GeneratedTables[T]["Row"]>;
    Insert: Shape<T, GeneratedTables[T]["Insert"]>;
    Update: Shape<T, GeneratedTables[T]["Update"]>;
    Relationships: GeneratedTables[T]["Relationships"];
  };
};

export type Database = Omit<Generated, "public"> & {
  public: Omit<Generated["public"], "Tables"> & { Tables: Tables };
};

export type SupabaseClient = BaseClient<Database>;

/** For a query whose table or column is only known at runtime. Check the names another way. */
export type UntypedClient = BaseClient;

export type TableName = keyof Tables;
export type Row<T extends TableName> = Tables[T]["Row"];
export type Insert<T extends TableName> = Tables[T]["Insert"];
export type Update<T extends TableName> = Tables[T]["Update"];
