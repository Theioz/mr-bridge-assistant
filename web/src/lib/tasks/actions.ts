"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { scheduleTask, unscheduleTask, type ScheduleBlock } from "@/lib/tasks/schedule-task";
import {
  createSeries,
  deleteSeries,
  detachOccurrence,
  dismissSeriesExpiry,
  extendSeries,
  updateSeries,
} from "@/lib/tasks/series";
import type { SeriesDraft } from "@/lib/tasks/recurrence";
import { restoreTask as restoreTaskOp } from "@/lib/tasks/restore";

export async function addTask(
  title: string,
  priority: string,
  dueDate: string,
  listId: string,
  schedule: ScheduleBlock | null,
  recurrence: SeriesDraft | null,
): Promise<{ error?: string; warning?: string }> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Unauthorized" };

    // A repeating task is a SERIES, not a task — createSeries writes the rule and materializes the
    // occurrences, so there is no standalone row to insert here. Calendar blocks are deliberately
    // not applied to a series in v1 (#468): scheduling a whole series onto Google Calendar is its
    // own problem, and silently blocking only the first occurrence would be a lie.
    if (recurrence) {
      const res = await createSeries({
        supabase,
        userId: user.id,
        title,
        freq: recurrence.freq,
        interval: recurrence.interval,
        byweekday: recurrence.byweekday,
        starts_on: recurrence.starts_on,
        ends_on: recurrence.ends_on,
        priority: (priority || "medium") as "high" | "medium" | "low",
        list_id: listId || null,
      });
      if (!res.ok) return { error: res.error };
      revalidatePath("/tasks");
      revalidatePath("/dashboard");
      return schedule
        ? { warning: "Repeating task created. Calendar blocks aren't applied to a series yet." }
        : {};
    }

    const { data: inserted, error } = await supabase
      .from("tasks")
      .insert({
        user_id: user.id,
        title,
        priority: priority || "medium",
        status: "active",
        due_date: dueDate || null,
        list_id: listId || null,
      })
      .select("id")
      .single();
    if (error) return { error: error.message };
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    // Optionally drop it on the calendar in the same action.
    if (schedule && inserted?.id) {
      const res = await scheduleTask({
        supabase,
        userId: user.id,
        taskId: inserted.id,
        block: schedule,
      });
      revalidatePath("/tasks");
      if (res.ok && !res.calendar_synced) {
        return { warning: `Task added; calendar didn't sync: ${res.calendar_error ?? "unknown"}` };
      }
    }
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to add task" };
  }
}

export async function completeTask(taskId: string): Promise<{ error?: string }> {
  try {
    const supabase = await createClient();
    // Active subtasks first: if either write fails the parent is still on the list to retry.
    const { error: subtaskError } = await supabase
      .from("tasks")
      .update({ status: "completed" })
      .eq("parent_id", taskId)
      .eq("status", "active");
    if (subtaskError) return { error: subtaskError.message };
    const { error } = await supabase.from("tasks").update({ status: "completed" }).eq("id", taskId);
    if (error) return { error: error.message };
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to complete task" };
  }
}

export async function restoreTask(taskId: string): Promise<{ error?: string }> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Unauthorized" };
    const res = await restoreTaskOp({ supabase, userId: user.id, taskId });
    if (!res.ok) return { error: res.error ?? "Failed to restore task" };
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to restore task" };
  }
}

export async function archiveTask(taskId: string): Promise<{ error?: string }> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.from("tasks").update({ status: "archived" }).eq("id", taskId);
    if (error) return { error: error.message };
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to archive task" };
  }
}

export async function updateTask(
  taskId: string,
  fields: {
    title?: string;
    due_date?: string | null;
    priority?: string | null;
    list_id?: string | null;
    blocked_by?: string | null;
  },
): Promise<{ error?: string }> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.from("tasks").update(fields).eq("id", taskId);
    if (error) return { error: error.message };
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to update task" };
  }
}

export async function addSubtask(parentId: string, title: string): Promise<{ error?: string }> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Unauthorized" };
    const { error } = await supabase.from("tasks").insert({
      user_id: user.id,
      title,
      parent_id: parentId,
      status: "active",
      priority: null,
      due_date: null,
    });
    if (error) return { error: error.message };
    revalidatePath("/tasks");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to add subtask" };
  }
}

export async function completeSubtask(id: string): Promise<{ error?: string }> {
  try {
    const supabase = await createClient();
    // Get parent_id before completing
    const { data: subtask } = await supabase
      .from("tasks")
      .select("parent_id")
      .eq("id", id)
      .single();
    const { error } = await supabase.from("tasks").update({ status: "completed" }).eq("id", id);
    if (error) return { error: error.message };
    // Check if all siblings are now completed — if so, complete parent
    if (subtask?.parent_id) {
      const { data: siblings } = await supabase
        .from("tasks")
        .select("status")
        .eq("parent_id", subtask.parent_id);
      const allDone = (siblings ?? []).every((s) => s.status === "completed");
      if (allDone) {
        const { error: parentError } = await supabase
          .from("tasks")
          .update({ status: "completed" })
          .eq("id", subtask.parent_id);
        if (parentError) {
          revalidatePath("/tasks");
          return {
            error: `Subtask done, but its task couldn't be completed: ${parentError.message}`,
          };
        }
      }
    }
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to complete subtask" };
  }
}

export async function deleteSubtask(id: string): Promise<{ error?: string }> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.from("tasks").delete().eq("id", id);
    if (error) return { error: error.message };
    revalidatePath("/tasks");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to delete subtask" };
  }
}

export async function createList(name: string): Promise<{ error?: string; id?: string }> {
  try {
    const trimmed = name.trim();
    if (!trimmed) return { error: "List name cannot be empty" };
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Unauthorized" };
    // A list is a folder — dedup case-insensitively so two "Groceries" can't exist.
    const { data: existing } = await supabase
      .from("task_lists")
      .select("id")
      .eq("user_id", user.id)
      .ilike("name", trimmed)
      .maybeSingle();
    if (existing) return { id: existing.id };
    const { data, error } = await supabase
      .from("task_lists")
      .insert({ user_id: user.id, name: trimmed })
      .select("id")
      .single();
    if (error) return { error: error.message };
    revalidatePath("/tasks");
    return { id: data?.id };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to create list" };
  }
}

export async function renameList(id: string, name: string): Promise<{ error?: string }> {
  try {
    const trimmed = name.trim();
    if (!trimmed) return { error: "List name cannot be empty" };
    const supabase = await createClient();
    const { error } = await supabase.from("task_lists").update({ name: trimmed }).eq("id", id);
    if (error) return { error: error.message };
    revalidatePath("/tasks");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to rename list" };
  }
}

export async function deleteList(id: string): Promise<{ error?: string }> {
  try {
    const supabase = await createClient();
    // FK is `on delete set null`, so a list's tasks survive as uncategorised.
    const { error } = await supabase.from("task_lists").delete().eq("id", id);
    if (error) return { error: error.message };
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to delete list" };
  }
}

export async function scheduleTaskAction(
  taskId: string,
  block: ScheduleBlock,
): Promise<{ error?: string; warning?: string }> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Unauthorized" };
    const res = await scheduleTask({ supabase, userId: user.id, taskId, block });
    if (!res.ok) return { error: res.error ?? "Failed to schedule" };
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    // The block saved even if Google didn't — surface that as a soft warning, not a failure.
    return res.calendar_synced
      ? {}
      : { warning: `Saved, but calendar didn't sync: ${res.calendar_error ?? "unknown"}` };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to schedule" };
  }
}

export async function unscheduleTaskAction(
  taskId: string,
): Promise<{ error?: string; warning?: string }> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Unauthorized" };
    const res = await unscheduleTask({ supabase, userId: user.id, taskId });
    if (!res.ok) return { error: res.error ?? "Failed to remove from calendar" };
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    return res.calendar_synced
      ? {}
      : {
          warning: `Block cleared, but the calendar event may remain: ${res.calendar_error ?? "unknown"}`,
        };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to remove from calendar" };
  }
}

export async function extendSeriesAction(
  seriesId: string,
  endsOn: string | null,
): Promise<{ error?: string; ends_on?: string }> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Unauthorized" };
    const res = await extendSeries({
      supabase,
      userId: user.id,
      seriesId,
      newEndsOn: endsOn,
      months: 3,
    });
    if (!res.ok) return { error: res.error ?? "Failed to extend" };
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    return { ends_on: (res.series?.ends_on as string) ?? undefined };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to extend" };
  }
}

export async function dismissSeriesAction(seriesId: string): Promise<{ error?: string }> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Unauthorized" };
    const res = await dismissSeriesExpiry({ supabase, userId: user.id, seriesId });
    if (!res.ok) return { error: res.error ?? "Failed to dismiss" };
    revalidatePath("/tasks");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to dismiss" };
  }
}

export async function detachOccurrenceAction(taskId: string): Promise<{ error?: string }> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Unauthorized" };
    const res = await detachOccurrence({ supabase, userId: user.id, taskId });
    if (!res.ok) return { error: res.error ?? "Failed to detach" };
    revalidatePath("/tasks");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to detach" };
  }
}

export async function updateSeriesAction(
  seriesId: string,
  fields: {
    title?: string;
    priority?: string | null;
    list_id?: string | null;
    ends_on?: string | null;
  },
): Promise<{ error?: string }> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Unauthorized" };
    const res = await updateSeries({ supabase, userId: user.id, seriesId, fields });
    if (!res.ok) return { error: res.error ?? "Failed to update series" };
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to update series" };
  }
}

export async function stopSeriesAction(seriesId: string): Promise<{ error?: string }> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Unauthorized" };
    const res = await deleteSeries({ supabase, userId: user.id, seriesId });
    if (!res.ok) return { error: res.error ?? "Failed to stop repeating" };
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    return {};
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to stop repeating" };
  }
}
