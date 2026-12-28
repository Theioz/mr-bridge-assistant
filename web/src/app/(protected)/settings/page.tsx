export const dynamic = "force-dynamic";

import { TimezoneSettings } from "@/components/settings/timezone-settings";
import { HOME_TZ, TIMEZONE_KEY } from "@/lib/timezone";
import { Suspense } from "react";
import { profileMap } from "@/lib/profile-map";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { ProfileForm } from "@/components/settings/profile-form";

export const metadata: Metadata = {
  title: "Settings",
  description: "Appearance, profile, location, and integrations.",
};
import { AppearanceSettings } from "@/components/settings/appearance-settings";
import { FitnessSettings } from "@/components/settings/fitness-settings";
import { IntegrationsSettings } from "@/components/settings/integrations-settings";
import { EquipmentSettings } from "@/components/settings/equipment-settings";
import { createServiceClient } from "@/lib/supabase/service";
import { integrationSummary } from "@/lib/integrations/tokens";
import { lastSyncStatus } from "@/lib/sync/log";
import {
  loadMetricPreferences,
  METRIC_DEFAULTS,
  type MetricPreferences,
} from "@/lib/metric-preferences";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { isSettingsTab, type SettingsTab } from "@/lib/settings-tabs";
import { DataSettings } from "@/components/settings/data-settings";
import { StatusSettings } from "@/components/settings/status-settings";
import { loadJobStatuses } from "@/lib/status/jobs";
import {
  addEquipment,
  deleteProfile,
  disconnectGoogle,
  disconnectGoogleHealth,
  disconnectOura,
  removeEquipment,
  saveMetricPreferences,
  saveWorkoutPrefs,
  saveTimezone,
  updateProfile,
} from "@/lib/settings/actions";

async function SettingsContent({
  params,
  activeTab,
}: {
  params: Record<string, string>;
  activeTab: SettingsTab;
}) {
  if (activeTab === "appearance") {
    return <AppearanceSettings />;
  }

  if (activeTab === "data") {
    return <DataSettings />;
  }

  if (activeTab === "status") {
    const now = new Date();
    return <StatusSettings jobs={await loadJobStatuses(createServiceClient(), now)} now={now} />;
  }

  const supabase = await createClient();
  const db = createServiceClient();

  if (activeTab === "integrations") {
    // Wave 1 — only need the authenticated user
    const {
      data: { user },
    } = await supabase.auth.getUser();

    // Wave 2 — all integration loads, sync statuses, and metric preferences in parallel
    const [
      googleIntegration,
      ouraIntegration,
      googleHealthIntegration,
      ouraLastSync,
      googleHealthLastSync,
      metricPreferences,
    ] = await Promise.all([
      user ? integrationSummary(db, user.id, "google") : null,
      user ? integrationSummary(db, user.id, "oura") : null,
      user ? integrationSummary(db, user.id, "google_health") : null,
      lastSyncStatus(db, "oura").catch((): null => null),
      lastSyncStatus(db, "google_health").catch((): null => null),
      user
        ? loadMetricPreferences(db, user.id).catch((): MetricPreferences => ({
            ...METRIC_DEFAULTS,
          }))
        : Promise.resolve<MetricPreferences>({ ...METRIC_DEFAULTS }),
    ]);

    return (
      <IntegrationsSettings
        googleIntegration={googleIntegration}
        disconnectAction={disconnectGoogle}
        ouraIntegration={ouraIntegration}
        disconnectOuraAction={disconnectOura}
        ouraLastSync={ouraLastSync}
        googleHealthIntegration={googleHealthIntegration}
        disconnectGoogleHealthAction={disconnectGoogleHealth}
        googleHealthLastSync={googleHealthLastSync}
        metricPreferences={metricPreferences}
        saveMetricPreferencesAction={saveMetricPreferences}
        errorParam={params.error}
      />
    );
  }

  // profile, fitness — both need the profile table
  const profilePromise = supabase.from("profile").select("key,value");
  const equipmentPromise =
    activeTab === "fitness"
      ? supabase
          .from("user_equipment")
          .select("id,equipment_type,weight_lbs,resistance_level,count,notes")
          .order("equipment_type")
      : Promise.resolve({
          data: [] as {
            id: string;
            equipment_type: string;
            weight_lbs: number | null;
            resistance_level: string | null;
            count: number;
            notes: string | null;
          }[],
        });

  const [{ data }, { data: equipmentData }] = await Promise.all([profilePromise, equipmentPromise]);

  const values = profileMap(data);

  if (activeTab === "profile") {
    const zones = Intl.supportedValuesOf("timeZone");
    const zone = values[TIMEZONE_KEY] ?? "";
    return (
      <>
        <ProfileForm values={values} updateAction={updateProfile} deleteAction={deleteProfile} />
        <TimezoneSettings
          current={zone}
          home={HOME_TZ}
          // A phone may name its zone in a way this list does not (Asia/Kolkata and Asia/Calcutta).
          zones={!zone || zones.includes(zone) ? zones : [zone, ...zones]}
          saveAction={saveTimezone}
        />
      </>
    );
  }

  // activeTab === "fitness"
  return (
    <>
      <FitnessSettings
        restTimerEnabled={values["rest_timer_enabled"] !== "0"}
        proactivityEnabled={values["proactivity_enabled"] !== "0"}
        updateAction={updateProfile}
        initialFitnessGoal={values["fitness_goal"] ?? ""}
        initialGoalPhase={values["goal_phase"] ?? ""}
        initialFitnessLevel={values["fitness_level"] ?? ""}
        initialWorkoutDaysPerWeek={values["workout_days_per_week"] ?? ""}
        initialWorkoutPrefs={JSON.parse(values["workout_preferences"] ?? "[]") as string[]}
        initialEquipment={JSON.parse(values["equipment_preference"] ?? "[]") as string[]}
        initialPreferredWorkoutTimes={
          JSON.parse(values["preferred_workout_times"] ?? "{}") as Record<string, string>
        }
        saveWorkoutPrefsAction={saveWorkoutPrefs}
      />
      <EquipmentSettings
        items={equipmentData ?? []}
        addAction={addEquipment}
        removeAction={removeEquipment}
      />
    </>
  );
}

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const params = await searchParams;
  // One list of tabs: settings-tabs.tsx. A second copy here once kept "usage" after the Status
  // tab replaced it, so /settings?tab=status silently fell back to Profile (#761).
  const activeTab: SettingsTab = isSettingsTab(params.tab) ? params.tab : "profile";

  return (
    <div className="max-w-2xl">
      <header style={{ marginBottom: "var(--space-2)" }}>
        <h1
          className="font-heading"
          style={{
            fontSize: "var(--t-h1)",
            fontWeight: 600,
            color: "var(--color-text)",
            letterSpacing: "-0.02em",
          }}
        >
          Settings
        </h1>
        <p
          className="mt-1"
          style={{ fontSize: "var(--t-micro)", color: "var(--color-text-muted)" }}
        >
          Edit and save changes inline. Press Enter or click Save on any field.
        </p>
      </header>

      <SettingsTabs activeTab={activeTab} />

      <Suspense fallback={<div style={{ minHeight: 400 }} />}>
        <SettingsContent activeTab={activeTab} params={params} />
      </Suspense>
    </div>
  );
}
