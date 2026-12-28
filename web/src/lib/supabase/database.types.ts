// Generated from supabase/migrations by `npm run types`. Do not edit.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      backlog_items: {
        Row: {
          cover_url: string | null;
          created_at: string;
          creator: string | null;
          description: string | null;
          external_id: string | null;
          external_source: string | null;
          finished_at: string | null;
          id: string;
          media_type: Database["public"]["Enums"]["media_type"];
          metadata: Json | null;
          priority: number;
          rate_prompt_at: string | null;
          rating: number | null;
          release_date: string | null;
          review: string | null;
          share_token: string | null;
          started_at: string | null;
          status: Database["public"]["Enums"]["backlog_status"];
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          cover_url?: string | null;
          created_at?: string;
          creator?: string | null;
          description?: string | null;
          external_id?: string | null;
          external_source?: string | null;
          finished_at?: string | null;
          id?: string;
          media_type: Database["public"]["Enums"]["media_type"];
          metadata?: Json | null;
          priority?: number;
          rate_prompt_at?: string | null;
          rating?: number | null;
          release_date?: string | null;
          review?: string | null;
          share_token?: string | null;
          started_at?: string | null;
          status?: Database["public"]["Enums"]["backlog_status"];
          title: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          cover_url?: string | null;
          created_at?: string;
          creator?: string | null;
          description?: string | null;
          external_id?: string | null;
          external_source?: string | null;
          finished_at?: string | null;
          id?: string;
          media_type?: Database["public"]["Enums"]["media_type"];
          metadata?: Json | null;
          priority?: number;
          rate_prompt_at?: string | null;
          rating?: number | null;
          release_date?: string | null;
          review?: string | null;
          share_token?: string | null;
          started_at?: string | null;
          status?: Database["public"]["Enums"]["backlog_status"];
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      backlog_sessions: {
        Row: {
          created_at: string;
          finished_at: string | null;
          id: string;
          item_id: string;
          notes: string | null;
          started_at: string | null;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          finished_at?: string | null;
          id?: string;
          item_id: string;
          notes?: string | null;
          started_at?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          finished_at?: string | null;
          id?: string;
          item_id?: string;
          notes?: string | null;
          started_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "backlog_sessions_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "backlog_items";
            referencedColumns: ["id"];
          },
        ];
      };
      body_measurements: {
        Row: {
          created_at: string;
          date: string;
          id: string;
          notes: string | null;
          user_id: string;
          waist_in: number | null;
        };
        Insert: {
          created_at?: string;
          date: string;
          id?: string;
          notes?: string | null;
          user_id: string;
          waist_in?: number | null;
        };
        Update: {
          created_at?: string;
          date?: string;
          id?: string;
          notes?: string | null;
          user_id?: string;
          waist_in?: number | null;
        };
        Relationships: [];
      };
      cooks: {
        Row: {
          calories: number | null;
          carbs_g: number | null;
          cooked_on: string;
          created_at: string;
          fat_g: number | null;
          fiber_g: number | null;
          id: string;
          metadata: Json;
          name: string;
          notes: string | null;
          portions: number;
          portions_remaining: number;
          protein_g: number | null;
          recipe_id: string | null;
          user_id: string;
        };
        Insert: {
          calories?: number | null;
          carbs_g?: number | null;
          cooked_on: string;
          created_at?: string;
          fat_g?: number | null;
          fiber_g?: number | null;
          id?: string;
          metadata?: Json;
          name: string;
          notes?: string | null;
          portions?: number;
          portions_remaining: number;
          protein_g?: number | null;
          recipe_id?: string | null;
          user_id: string;
        };
        Update: {
          calories?: number | null;
          carbs_g?: number | null;
          cooked_on?: string;
          created_at?: string;
          fat_g?: number | null;
          fiber_g?: number | null;
          id?: string;
          metadata?: Json;
          name?: string;
          notes?: string | null;
          portions?: number;
          portions_remaining?: number;
          protein_g?: number | null;
          recipe_id?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cooks_recipe_id_fkey";
            columns: ["recipe_id"];
            isOneToOne: false;
            referencedRelation: "recipes";
            referencedColumns: ["id"];
          },
        ];
      };
      exercise_prs: {
        Row: {
          exercise_name: string;
          id: string;
          rep_pr_achieved_at: string | null;
          rep_pr_reps: number | null;
          rep_pr_weight_kg: number | null;
          updated_at: string | null;
          user_id: string;
          volume_pr_achieved_at: string | null;
          volume_pr_kg: number | null;
          volume_pr_session_id: string | null;
          weight_pr_achieved_at: string | null;
          weight_pr_kg: number | null;
          weight_pr_set_id: string | null;
        };
        Insert: {
          exercise_name: string;
          id?: string;
          rep_pr_achieved_at?: string | null;
          rep_pr_reps?: number | null;
          rep_pr_weight_kg?: number | null;
          updated_at?: string | null;
          user_id: string;
          volume_pr_achieved_at?: string | null;
          volume_pr_kg?: number | null;
          volume_pr_session_id?: string | null;
          weight_pr_achieved_at?: string | null;
          weight_pr_kg?: number | null;
          weight_pr_set_id?: string | null;
        };
        Update: {
          exercise_name?: string;
          id?: string;
          rep_pr_achieved_at?: string | null;
          rep_pr_reps?: number | null;
          rep_pr_weight_kg?: number | null;
          updated_at?: string | null;
          user_id?: string;
          volume_pr_achieved_at?: string | null;
          volume_pr_kg?: number | null;
          volume_pr_session_id?: string | null;
          weight_pr_achieved_at?: string | null;
          weight_pr_kg?: number | null;
          weight_pr_set_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "exercise_prs_volume_pr_session_id_fkey";
            columns: ["volume_pr_session_id"];
            isOneToOne: false;
            referencedRelation: "strength_sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "exercise_prs_weight_pr_set_id_fkey";
            columns: ["weight_pr_set_id"];
            isOneToOne: false;
            referencedRelation: "strength_session_sets";
            referencedColumns: ["id"];
          },
        ];
      };
      exercises: {
        Row: {
          created_at: string | null;
          cues: string[] | null;
          description: string | null;
          equipment: string | null;
          id: string;
          name: string;
          pattern: string | null;
          primary_muscles: string | null;
          source_note: string | null;
          updated_at: string | null;
        };
        Insert: {
          created_at?: string | null;
          cues?: string[] | null;
          description?: string | null;
          equipment?: string | null;
          id?: string;
          name: string;
          pattern?: string | null;
          primary_muscles?: string | null;
          source_note?: string | null;
          updated_at?: string | null;
        };
        Update: {
          created_at?: string | null;
          cues?: string[] | null;
          description?: string | null;
          equipment?: string | null;
          id?: string;
          name?: string;
          pattern?: string | null;
          primary_muscles?: string | null;
          source_note?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      fitness_log: {
        Row: {
          bmi: number | null;
          body_fat_pct: number | null;
          date: string;
          id: string;
          metadata: Json;
          muscle_mass_lb: number | null;
          source: string | null;
          user_id: string;
          visceral_fat: number | null;
          weight_lb: number | null;
        };
        Insert: {
          bmi?: number | null;
          body_fat_pct?: number | null;
          date: string;
          id?: string;
          metadata?: Json;
          muscle_mass_lb?: number | null;
          source?: string | null;
          user_id: string;
          visceral_fat?: number | null;
          weight_lb?: number | null;
        };
        Update: {
          bmi?: number | null;
          body_fat_pct?: number | null;
          date?: string;
          id?: string;
          metadata?: Json;
          muscle_mass_lb?: number | null;
          source?: string | null;
          user_id?: string;
          visceral_fat?: number | null;
          weight_lb?: number | null;
        };
        Relationships: [];
      };
      grocery_products: {
        Row: {
          asin: string;
          created_at: string;
          fdc_id: number | null;
          fresh: boolean;
          id: string;
          notes: string | null;
          pack_grams: number | null;
          packaged_food_id: string | null;
          price_cents: number | null;
          price_seen_at: string | null;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          asin: string;
          created_at?: string;
          fdc_id?: number | null;
          fresh?: boolean;
          id?: string;
          notes?: string | null;
          pack_grams?: number | null;
          packaged_food_id?: string | null;
          price_cents?: number | null;
          price_seen_at?: string | null;
          title: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          asin?: string;
          created_at?: string;
          fdc_id?: number | null;
          fresh?: boolean;
          id?: string;
          notes?: string | null;
          pack_grams?: number | null;
          packaged_food_id?: string | null;
          price_cents?: number | null;
          price_seen_at?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "grocery_products_packaged_food_id_fkey";
            columns: ["packaged_food_id"];
            isOneToOne: false;
            referencedRelation: "packaged_foods";
            referencedColumns: ["id"];
          },
        ];
      };
      habit_registry: {
        Row: {
          active: boolean;
          category: string | null;
          created_at: string;
          emoji: string | null;
          icon_key: string | null;
          id: string;
          metadata: Json;
          name: string;
          user_id: string;
        };
        Insert: {
          active?: boolean;
          category?: string | null;
          created_at?: string;
          emoji?: string | null;
          icon_key?: string | null;
          id?: string;
          metadata?: Json;
          name: string;
          user_id: string;
        };
        Update: {
          active?: boolean;
          category?: string | null;
          created_at?: string;
          emoji?: string | null;
          icon_key?: string | null;
          id?: string;
          metadata?: Json;
          name?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      habits: {
        Row: {
          completed: boolean;
          date: string;
          habit_id: string;
          id: string;
          metadata: Json;
          notes: string | null;
          user_id: string;
        };
        Insert: {
          completed?: boolean;
          date: string;
          habit_id: string;
          id?: string;
          metadata?: Json;
          notes?: string | null;
          user_id: string;
        };
        Update: {
          completed?: boolean;
          date?: string;
          habit_id?: string;
          id?: string;
          metadata?: Json;
          notes?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "habits_habit_id_fkey";
            columns: ["habit_id"];
            isOneToOne: false;
            referencedRelation: "habit_registry";
            referencedColumns: ["id"];
          },
        ];
      };
      inventory_draws: {
        Row: {
          cook_id: string | null;
          created_at: string;
          grams_applied: number | null;
          grams_requested: number | null;
          id: string;
          ingredient_label: string | null;
          inventory_item_id: string;
          match_method: string | null;
          quantity_applied: number;
          reversed_at: string | null;
          unit: string | null;
          user_id: string;
        };
        Insert: {
          cook_id?: string | null;
          created_at?: string;
          grams_applied?: number | null;
          grams_requested?: number | null;
          id?: string;
          ingredient_label?: string | null;
          inventory_item_id: string;
          match_method?: string | null;
          quantity_applied: number;
          reversed_at?: string | null;
          unit?: string | null;
          user_id: string;
        };
        Update: {
          cook_id?: string | null;
          created_at?: string;
          grams_applied?: number | null;
          grams_requested?: number | null;
          id?: string;
          ingredient_label?: string | null;
          inventory_item_id?: string;
          match_method?: string | null;
          quantity_applied?: number;
          reversed_at?: string | null;
          unit?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "inventory_draws_cook_id_fkey";
            columns: ["cook_id"];
            isOneToOne: false;
            referencedRelation: "cooks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_draws_inventory_item_id_fkey";
            columns: ["inventory_item_id"];
            isOneToOne: false;
            referencedRelation: "inventory_items";
            referencedColumns: ["id"];
          },
        ];
      };
      inventory_items: {
        Row: {
          added_date: string;
          category: string | null;
          created_at: string;
          expires_on: string | null;
          fdc_id: number | null;
          id: string;
          image_key: string | null;
          location: string;
          macros_cached_at: string | null;
          macros_per_100g: Json | null;
          macros_source: string | null;
          metadata: Json;
          name: string;
          notes: string | null;
          packaged_food_id: string | null;
          quantity: number | null;
          unit: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          added_date?: string;
          category?: string | null;
          created_at?: string;
          expires_on?: string | null;
          fdc_id?: number | null;
          id?: string;
          image_key?: string | null;
          location?: string;
          macros_cached_at?: string | null;
          macros_per_100g?: Json | null;
          macros_source?: string | null;
          metadata?: Json;
          name: string;
          notes?: string | null;
          packaged_food_id?: string | null;
          quantity?: number | null;
          unit?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          added_date?: string;
          category?: string | null;
          created_at?: string;
          expires_on?: string | null;
          fdc_id?: number | null;
          id?: string;
          image_key?: string | null;
          location?: string;
          macros_cached_at?: string | null;
          macros_per_100g?: Json | null;
          macros_source?: string | null;
          metadata?: Json;
          name?: string;
          notes?: string | null;
          packaged_food_id?: string | null;
          quantity?: number | null;
          unit?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "inventory_items_packaged_food_id_fkey";
            columns: ["packaged_food_id"];
            isOneToOne: false;
            referencedRelation: "packaged_foods";
            referencedColumns: ["id"];
          },
        ];
      };
      job_scout_reports: {
        Row: {
          created_at: string;
          date: string;
          markdown: string;
          stats: Json;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          date: string;
          markdown: string;
          stats?: Json;
          user_id: string;
        };
        Update: {
          created_at?: string;
          date?: string;
          markdown?: string;
          stats?: Json;
          user_id?: string;
        };
        Relationships: [];
      };
      jobs: {
        Row: {
          base_range: string | null;
          company: string;
          created_at: string;
          date_applied: string | null;
          date_rejected: string | null;
          decided_at: string | null;
          feedback: string | null;
          feedback_at: string | null;
          feedback_note: string | null;
          feedback_sent_at: string | null;
          first_seen: string | null;
          fit: string | null;
          id: string;
          last_seen: string | null;
          level: string | null;
          location: string | null;
          notes: string | null;
          notion_page_url: string | null;
          notion_url: string | null;
          pay: string | null;
          processed_at: string | null;
          reason: string | null;
          report_url: string | null;
          req_id: string | null;
          score: number | null;
          source: string;
          stage: string | null;
          status: string | null;
          title: string;
          total_comp_est: string | null;
          updated_at: string;
          url: string | null;
          user_id: string;
        };
        Insert: {
          base_range?: string | null;
          company: string;
          created_at?: string;
          date_applied?: string | null;
          date_rejected?: string | null;
          decided_at?: string | null;
          feedback?: string | null;
          feedback_at?: string | null;
          feedback_note?: string | null;
          feedback_sent_at?: string | null;
          first_seen?: string | null;
          fit?: string | null;
          id?: string;
          last_seen?: string | null;
          level?: string | null;
          location?: string | null;
          notes?: string | null;
          notion_page_url?: string | null;
          notion_url?: string | null;
          pay?: string | null;
          processed_at?: string | null;
          reason?: string | null;
          report_url?: string | null;
          req_id?: string | null;
          score?: number | null;
          source?: string;
          stage?: string | null;
          status?: string | null;
          title: string;
          total_comp_est?: string | null;
          updated_at?: string;
          url?: string | null;
          user_id: string;
        };
        Update: {
          base_range?: string | null;
          company?: string;
          created_at?: string;
          date_applied?: string | null;
          date_rejected?: string | null;
          decided_at?: string | null;
          feedback?: string | null;
          feedback_at?: string | null;
          feedback_note?: string | null;
          feedback_sent_at?: string | null;
          first_seen?: string | null;
          fit?: string | null;
          id?: string;
          last_seen?: string | null;
          level?: string | null;
          location?: string | null;
          notes?: string | null;
          notion_page_url?: string | null;
          notion_url?: string | null;
          pay?: string | null;
          processed_at?: string | null;
          reason?: string | null;
          report_url?: string | null;
          req_id?: string | null;
          score?: number | null;
          source?: string;
          stage?: string | null;
          status?: string | null;
          title?: string;
          total_comp_est?: string | null;
          updated_at?: string;
          url?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      journal_entries: {
        Row: {
          created_at: string | null;
          date: string;
          free_write: string | null;
          id: string;
          metadata: Json;
          responses: Json;
          updated_at: string | null;
          user_id: string;
        };
        Insert: {
          created_at?: string | null;
          date: string;
          free_write?: string | null;
          id?: string;
          metadata?: Json;
          responses?: Json;
          updated_at?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string | null;
          date?: string;
          free_write?: string | null;
          id?: string;
          metadata?: Json;
          responses?: Json;
          updated_at?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      meal_log: {
        Row: {
          calories: number | null;
          carbs_g: number | null;
          cook_id: string | null;
          date: string;
          fat_g: number | null;
          fiber_g: number | null;
          id: string;
          meal_plan_id: string | null;
          meal_type: string | null;
          metadata: Json;
          notes: string | null;
          origin: string | null;
          portions: number;
          protein_g: number | null;
          recipe_id: string | null;
          sodium_mg: number | null;
          source: string | null;
          standard_drinks: number | null;
          sugar_g: number | null;
          user_context: string | null;
          user_id: string;
        };
        Insert: {
          calories?: number | null;
          carbs_g?: number | null;
          cook_id?: string | null;
          date: string;
          fat_g?: number | null;
          fiber_g?: number | null;
          id?: string;
          meal_plan_id?: string | null;
          meal_type?: string | null;
          metadata?: Json;
          notes?: string | null;
          origin?: string | null;
          portions?: number;
          protein_g?: number | null;
          recipe_id?: string | null;
          sodium_mg?: number | null;
          source?: string | null;
          standard_drinks?: number | null;
          sugar_g?: number | null;
          user_context?: string | null;
          user_id: string;
        };
        Update: {
          calories?: number | null;
          carbs_g?: number | null;
          cook_id?: string | null;
          date?: string;
          fat_g?: number | null;
          fiber_g?: number | null;
          id?: string;
          meal_plan_id?: string | null;
          meal_type?: string | null;
          metadata?: Json;
          notes?: string | null;
          origin?: string | null;
          portions?: number;
          protein_g?: number | null;
          recipe_id?: string | null;
          sodium_mg?: number | null;
          source?: string | null;
          standard_drinks?: number | null;
          sugar_g?: number | null;
          user_context?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "meal_log_cook_id_fkey";
            columns: ["cook_id"];
            isOneToOne: false;
            referencedRelation: "cooks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "meal_log_meal_plan_id_fkey";
            columns: ["meal_plan_id"];
            isOneToOne: false;
            referencedRelation: "meal_plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "meal_log_recipe_id_fkey";
            columns: ["recipe_id"];
            isOneToOne: false;
            referencedRelation: "recipes";
            referencedColumns: ["id"];
          },
        ];
      };
      meal_plans: {
        Row: {
          cook_id: string | null;
          created_at: string;
          date: string;
          id: string;
          is_cheat: boolean;
          meal_type: string;
          name: string | null;
          notes: string | null;
          portions: number;
          recipe_id: string | null;
          status: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          cook_id?: string | null;
          created_at?: string;
          date: string;
          id?: string;
          is_cheat?: boolean;
          meal_type: string;
          name?: string | null;
          notes?: string | null;
          portions?: number;
          recipe_id?: string | null;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          cook_id?: string | null;
          created_at?: string;
          date?: string;
          id?: string;
          is_cheat?: boolean;
          meal_type?: string;
          name?: string | null;
          notes?: string | null;
          portions?: number;
          recipe_id?: string | null;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "meal_plans_cook_id_fkey";
            columns: ["cook_id"];
            isOneToOne: false;
            referencedRelation: "cooks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "meal_plans_recipe_id_fkey";
            columns: ["recipe_id"];
            isOneToOne: false;
            referencedRelation: "recipes";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          body: string | null;
          id: string;
          read_at: string | null;
          sent_at: string;
          title: string;
          type: string;
          user_id: string;
        };
        Insert: {
          body?: string | null;
          id?: string;
          read_at?: string | null;
          sent_at?: string;
          title: string;
          type: string;
          user_id: string;
        };
        Update: {
          body?: string | null;
          id?: string;
          read_at?: string | null;
          sent_at?: string;
          title?: string;
          type?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      packaged_foods: {
        Row: {
          brand: string;
          calories_per_100g: number;
          carbs_per_100g: number;
          created_at: string;
          fat_per_100g: number;
          fdc_proxy_id: number | null;
          fiber_per_100g: number | null;
          id: string;
          label_photographed_on: string;
          metadata: Json;
          net_weight_g: number | null;
          notes: string | null;
          prep_state: string;
          product: string;
          protein_per_100g: number;
          serving_label: string | null;
          serving_size_g: number;
          servings_per_container: number | null;
          sodium_mg_per_100g: number | null;
          sugar_per_100g: number | null;
          upc: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          brand: string;
          calories_per_100g: number;
          carbs_per_100g: number;
          created_at?: string;
          fat_per_100g: number;
          fdc_proxy_id?: number | null;
          fiber_per_100g?: number | null;
          id?: string;
          label_photographed_on?: string;
          metadata?: Json;
          net_weight_g?: number | null;
          notes?: string | null;
          prep_state?: string;
          product: string;
          protein_per_100g: number;
          serving_label?: string | null;
          serving_size_g: number;
          servings_per_container?: number | null;
          sodium_mg_per_100g?: number | null;
          sugar_per_100g?: number | null;
          upc?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          brand?: string;
          calories_per_100g?: number;
          carbs_per_100g?: number;
          created_at?: string;
          fat_per_100g?: number;
          fdc_proxy_id?: number | null;
          fiber_per_100g?: number | null;
          id?: string;
          label_photographed_on?: string;
          metadata?: Json;
          net_weight_g?: number | null;
          notes?: string | null;
          prep_state?: string;
          product?: string;
          protein_per_100g?: number;
          serving_label?: string | null;
          serving_size_g?: number;
          servings_per_container?: number | null;
          sodium_mg_per_100g?: number | null;
          sugar_per_100g?: number | null;
          upc?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      profile: {
        Row: {
          id: string;
          key: string;
          updated_at: string;
          user_id: string;
          value: string | null;
        };
        Insert: {
          id?: string;
          key: string;
          updated_at?: string;
          user_id: string;
          value?: string | null;
        };
        Update: {
          id?: string;
          key?: string;
          updated_at?: string;
          user_id?: string;
          value?: string | null;
        };
        Relationships: [];
      };
      recipes: {
        Row: {
          calories: number | null;
          carbs_g: number | null;
          created_at: string;
          cuisine: string | null;
          fat_g: number | null;
          fiber_g: number | null;
          id: string;
          ingredients: string | null;
          ingredients_json: Json | null;
          instructions: string | null;
          macros_computed_at: string | null;
          macros_confidence: string | null;
          metadata: Json;
          name: string;
          protein_g: number | null;
          steps_json: Json | null;
          tags: string[] | null;
          typical_portions: number | null;
          user_id: string;
        };
        Insert: {
          calories?: number | null;
          carbs_g?: number | null;
          created_at?: string;
          cuisine?: string | null;
          fat_g?: number | null;
          fiber_g?: number | null;
          id?: string;
          ingredients?: string | null;
          ingredients_json?: Json | null;
          instructions?: string | null;
          macros_computed_at?: string | null;
          macros_confidence?: string | null;
          metadata?: Json;
          name: string;
          protein_g?: number | null;
          steps_json?: Json | null;
          tags?: string[] | null;
          typical_portions?: number | null;
          user_id: string;
        };
        Update: {
          calories?: number | null;
          carbs_g?: number | null;
          created_at?: string;
          cuisine?: string | null;
          fat_g?: number | null;
          fiber_g?: number | null;
          id?: string;
          ingredients?: string | null;
          ingredients_json?: Json | null;
          instructions?: string | null;
          macros_computed_at?: string | null;
          macros_confidence?: string | null;
          metadata?: Json;
          name?: string;
          protein_g?: number | null;
          steps_json?: Json | null;
          tags?: string[] | null;
          typical_portions?: number | null;
          user_id?: string;
        };
        Relationships: [];
      };
      recovery_metrics: {
        Row: {
          active_cal: number | null;
          activity_score: number | null;
          avg_hrv: number | null;
          awake_hrs: number | null;
          bedtime: string | null;
          body_temp_delta: number | null;
          date: string;
          deep_hrs: number | null;
          id: string;
          light_hrs: number | null;
          metadata: Json;
          readiness: number | null;
          rem_hrs: number | null;
          resting_hr: number | null;
          sleep_efficiency: number | null;
          sleep_score: number | null;
          source: string;
          spo2_avg: number | null;
          steps: number | null;
          total_sleep_hrs: number | null;
          user_id: string;
          vo2_max: number | null;
        };
        Insert: {
          active_cal?: number | null;
          activity_score?: number | null;
          avg_hrv?: number | null;
          awake_hrs?: number | null;
          bedtime?: string | null;
          body_temp_delta?: number | null;
          date: string;
          deep_hrs?: number | null;
          id?: string;
          light_hrs?: number | null;
          metadata?: Json;
          readiness?: number | null;
          rem_hrs?: number | null;
          resting_hr?: number | null;
          sleep_efficiency?: number | null;
          sleep_score?: number | null;
          source?: string;
          spo2_avg?: number | null;
          steps?: number | null;
          total_sleep_hrs?: number | null;
          user_id: string;
          vo2_max?: number | null;
        };
        Update: {
          active_cal?: number | null;
          activity_score?: number | null;
          avg_hrv?: number | null;
          awake_hrs?: number | null;
          bedtime?: string | null;
          body_temp_delta?: number | null;
          date?: string;
          deep_hrs?: number | null;
          id?: string;
          light_hrs?: number | null;
          metadata?: Json;
          readiness?: number | null;
          rem_hrs?: number | null;
          resting_hr?: number | null;
          sleep_efficiency?: number | null;
          sleep_score?: number | null;
          source?: string;
          spo2_avg?: number | null;
          steps?: number | null;
          total_sleep_hrs?: number | null;
          user_id?: string;
          vo2_max?: number | null;
        };
        Relationships: [];
      };
      strength_session_sets: {
        Row: {
          completed: boolean;
          created_at: string;
          exercise_name: string;
          exercise_order: number;
          id: string;
          notes: string | null;
          reps: number | null;
          rpe: number | null;
          session_id: string;
          set_number: number;
          weight_kg: number | null;
        };
        Insert: {
          completed?: boolean;
          created_at?: string;
          exercise_name: string;
          exercise_order: number;
          id?: string;
          notes?: string | null;
          reps?: number | null;
          rpe?: number | null;
          session_id: string;
          set_number: number;
          weight_kg?: number | null;
        };
        Update: {
          completed?: boolean;
          created_at?: string;
          exercise_name?: string;
          exercise_order?: number;
          id?: string;
          notes?: string | null;
          reps?: number | null;
          rpe?: number | null;
          session_id?: string;
          set_number?: number;
          weight_kg?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "strength_session_sets_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "strength_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      strength_sessions: {
        Row: {
          completed_at: string | null;
          created_at: string;
          id: string;
          notes: string | null;
          perceived_effort: number | null;
          performed_on: string;
          started_at: string | null;
          user_id: string;
          workout_plan_id: string | null;
        };
        Insert: {
          completed_at?: string | null;
          created_at?: string;
          id?: string;
          notes?: string | null;
          perceived_effort?: number | null;
          performed_on: string;
          started_at?: string | null;
          user_id: string;
          workout_plan_id?: string | null;
        };
        Update: {
          completed_at?: string | null;
          created_at?: string;
          id?: string;
          notes?: string | null;
          perceived_effort?: number | null;
          performed_on?: string;
          started_at?: string | null;
          user_id?: string;
          workout_plan_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "strength_sessions_workout_plan_id_fkey";
            columns: ["workout_plan_id"];
            isOneToOne: false;
            referencedRelation: "workout_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      study_log: {
        Row: {
          date: string;
          duration_mins: number | null;
          id: string;
          metadata: Json;
          notes: string | null;
          subject: string;
          user_id: string;
        };
        Insert: {
          date: string;
          duration_mins?: number | null;
          id?: string;
          metadata?: Json;
          notes?: string | null;
          subject: string;
          user_id: string;
        };
        Update: {
          date?: string;
          duration_mins?: number | null;
          id?: string;
          metadata?: Json;
          notes?: string | null;
          subject?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      sync_log: {
        Row: {
          error_message: string | null;
          id: string;
          records_written: number | null;
          source: string;
          status: string;
          synced_at: string;
        };
        Insert: {
          error_message?: string | null;
          id?: string;
          records_written?: number | null;
          source: string;
          status: string;
          synced_at?: string;
        };
        Update: {
          error_message?: string | null;
          id?: string;
          records_written?: number | null;
          source?: string;
          status?: string;
          synced_at?: string;
        };
        Relationships: [];
      };
      task_lists: {
        Row: {
          color: string | null;
          created_at: string;
          id: string;
          name: string;
          sort_order: number;
          user_id: string;
        };
        Insert: {
          color?: string | null;
          created_at?: string;
          id?: string;
          name: string;
          sort_order?: number;
          user_id: string;
        };
        Update: {
          color?: string | null;
          created_at?: string;
          id?: string;
          name?: string;
          sort_order?: number;
          user_id?: string;
        };
        Relationships: [];
      };
      task_series: {
        Row: {
          byweekday: number[] | null;
          created_at: string;
          ends_on: string | null;
          expiry_dismissed_at: string | null;
          freq: string;
          id: string;
          interval: number;
          last_spawned: string | null;
          list_id: string | null;
          priority: string | null;
          starts_on: string;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          byweekday?: number[] | null;
          created_at?: string;
          ends_on?: string | null;
          expiry_dismissed_at?: string | null;
          freq: string;
          id?: string;
          interval?: number;
          last_spawned?: string | null;
          list_id?: string | null;
          priority?: string | null;
          starts_on: string;
          title: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          byweekday?: number[] | null;
          created_at?: string;
          ends_on?: string | null;
          expiry_dismissed_at?: string | null;
          freq?: string;
          id?: string;
          interval?: number;
          last_spawned?: string | null;
          list_id?: string | null;
          priority?: string | null;
          starts_on?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "task_series_list_id_fkey";
            columns: ["list_id"];
            isOneToOne: false;
            referencedRelation: "task_lists";
            referencedColumns: ["id"];
          },
        ];
      };
      tasks: {
        Row: {
          blocked_by: string | null;
          calendar_event_id: string | null;
          category: string | null;
          completed_at: string | null;
          created_at: string;
          due_date: string | null;
          id: string;
          list_id: string | null;
          metadata: Json;
          occurrence_date: string | null;
          parent_id: string | null;
          priority: string | null;
          scheduled_all_day: boolean;
          scheduled_end: string | null;
          scheduled_start: string | null;
          series_id: string | null;
          status: string;
          title: string;
          user_id: string;
        };
        Insert: {
          blocked_by?: string | null;
          calendar_event_id?: string | null;
          category?: string | null;
          completed_at?: string | null;
          created_at?: string;
          due_date?: string | null;
          id?: string;
          list_id?: string | null;
          metadata?: Json;
          occurrence_date?: string | null;
          parent_id?: string | null;
          priority?: string | null;
          scheduled_all_day?: boolean;
          scheduled_end?: string | null;
          scheduled_start?: string | null;
          series_id?: string | null;
          status?: string;
          title: string;
          user_id: string;
        };
        Update: {
          blocked_by?: string | null;
          calendar_event_id?: string | null;
          category?: string | null;
          completed_at?: string | null;
          created_at?: string;
          due_date?: string | null;
          id?: string;
          list_id?: string | null;
          metadata?: Json;
          occurrence_date?: string | null;
          parent_id?: string | null;
          priority?: string | null;
          scheduled_all_day?: boolean;
          scheduled_end?: string | null;
          scheduled_start?: string | null;
          series_id?: string | null;
          status?: string;
          title?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tasks_blocked_by_fkey";
            columns: ["blocked_by"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tasks_list_id_fkey";
            columns: ["list_id"];
            isOneToOne: false;
            referencedRelation: "task_lists";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tasks_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tasks_series_id_fkey";
            columns: ["series_id"];
            isOneToOne: false;
            referencedRelation: "task_series";
            referencedColumns: ["id"];
          },
        ];
      };
      usda_food_picks: {
        Row: {
          created_at: string;
          description: string;
          fdc_id: number;
          hits: number;
          last_used_at: string;
          query: string;
        };
        Insert: {
          created_at?: string;
          description: string;
          fdc_id: number;
          hits?: number;
          last_used_at?: string;
          query: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          fdc_id?: number;
          hits?: number;
          last_used_at?: string;
          query?: string;
        };
        Relationships: [];
      };
      user_equipment: {
        Row: {
          count: number;
          created_at: string;
          equipment_type: string;
          id: string;
          notes: string | null;
          resistance_level: string | null;
          updated_at: string;
          user_id: string;
          weight_lbs: number | null;
        };
        Insert: {
          count?: number;
          created_at?: string;
          equipment_type: string;
          id?: string;
          notes?: string | null;
          resistance_level?: string | null;
          updated_at?: string;
          user_id: string;
          weight_lbs?: number | null;
        };
        Update: {
          count?: number;
          created_at?: string;
          equipment_type?: string;
          id?: string;
          notes?: string | null;
          resistance_level?: string | null;
          updated_at?: string;
          user_id?: string;
          weight_lbs?: number | null;
        };
        Relationships: [];
      };
      user_integrations: {
        Row: {
          access_token: string | null;
          access_token_expires_at: string | null;
          connected_at: string;
          id: string;
          provider: string;
          refresh_token_encrypted: string;
          scopes: string[];
          updated_at: string;
          user_id: string;
        };
        Insert: {
          access_token?: string | null;
          access_token_expires_at?: string | null;
          connected_at?: string;
          id?: string;
          provider: string;
          refresh_token_encrypted: string;
          scopes?: string[];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          access_token?: string | null;
          access_token_expires_at?: string | null;
          connected_at?: string;
          id?: string;
          provider?: string;
          refresh_token_encrypted?: string;
          scopes?: string[];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      user_metric_preferences: {
        Row: {
          metric: string;
          preferred_source: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          metric: string;
          preferred_source: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          metric?: string;
          preferred_source?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      web_vitals: {
        Row: {
          created_at: string;
          dpr: number | null;
          effective_type: string | null;
          id: string;
          metric: string;
          mobile: boolean | null;
          nav_type: string | null;
          rating: string | null;
          route: string;
          user_id: string;
          value: number;
          viewport_h: number | null;
          viewport_w: number | null;
        };
        Insert: {
          created_at?: string;
          dpr?: number | null;
          effective_type?: string | null;
          id?: string;
          metric: string;
          mobile?: boolean | null;
          nav_type?: string | null;
          rating?: string | null;
          route: string;
          user_id?: string;
          value: number;
          viewport_h?: number | null;
          viewport_w?: number | null;
        };
        Update: {
          created_at?: string;
          dpr?: number | null;
          effective_type?: string | null;
          id?: string;
          metric?: string;
          mobile?: boolean | null;
          nav_type?: string | null;
          rating?: string | null;
          route?: string;
          user_id?: string;
          value?: number;
          viewport_h?: number | null;
          viewport_w?: number | null;
        };
        Relationships: [];
      };
      workout_plans: {
        Row: {
          calendar_event_id: string | null;
          cancel_reason: string | null;
          cancelled_at: string | null;
          cooldown: Json;
          created_at: string | null;
          date: string;
          id: string;
          name: string | null;
          notes: string | null;
          status: string;
          updated_at: string | null;
          user_id: string;
          warmup: Json;
          workout: Json;
        };
        Insert: {
          calendar_event_id?: string | null;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cooldown?: Json;
          created_at?: string | null;
          date: string;
          id?: string;
          name?: string | null;
          notes?: string | null;
          status?: string;
          updated_at?: string | null;
          user_id: string;
          warmup?: Json;
          workout?: Json;
        };
        Update: {
          calendar_event_id?: string | null;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cooldown?: Json;
          created_at?: string | null;
          date?: string;
          id?: string;
          name?: string | null;
          notes?: string | null;
          status?: string;
          updated_at?: string | null;
          user_id?: string;
          warmup?: Json;
          workout?: Json;
        };
        Relationships: [];
      };
      workout_sessions: {
        Row: {
          activity: string;
          avg_hr: number | null;
          calories: number | null;
          date: string;
          duration_mins: number | null;
          id: string;
          metadata: Json;
          notes: string | null;
          source: string | null;
          start_time: string | null;
          user_id: string;
        };
        Insert: {
          activity: string;
          avg_hr?: number | null;
          calories?: number | null;
          date: string;
          duration_mins?: number | null;
          id?: string;
          metadata?: Json;
          notes?: string | null;
          source?: string | null;
          start_time?: string | null;
          user_id: string;
        };
        Update: {
          activity?: string;
          avg_hr?: number | null;
          calories?: number | null;
          date?: string;
          duration_mins?: number | null;
          id?: string;
          metadata?: Json;
          notes?: string | null;
          source?: string | null;
          start_time?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      habit_streaks: {
        Row: {
          best: number | null;
          habit_id: string | null;
          last_date: string | null;
          last_run: number | null;
          user_id: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "habits_habit_id_fkey";
            columns: ["habit_id"];
            isOneToOne: false;
            referencedRelation: "habit_registry";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      decrypt_integration_token: {
        Args: { encrypted: string; key: string };
        Returns: string;
      };
      encrypt_integration_token: {
        Args: { key: string; token: string };
        Returns: string;
      };
    };
    Enums: {
      backlog_status: "backlog" | "active" | "paused" | "finished" | "dropped";
      media_type: "game" | "show" | "movie" | "book";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      backlog_status: ["backlog", "active", "paused", "finished", "dropped"],
      media_type: ["game", "show", "movie", "book"],
    },
  },
} as const;
