import type { createClient } from "@/lib/supabase/server";

/**
 * The product events Houseful records. Keep this list small and meaningful:
 * every name should answer a question about activation or the first-week
 * habit, not just decorate a dashboard.
 */
export const EVENT_NAMES = [
  "onboarding_viewed",
  "household_created",
  "household_joined",
  "quickstart_started",
  "quickstart_completed",
  "setup_started",
  "setup_completed",
  "app_opened",
  "task_completed",
  "first_task_completed",
  "third_task_completed",
  "second_member_joined",
  "feed_opened",
  "task_shared",
  "heart_given",
] as const;

export type EventName = (typeof EVENT_NAMES)[number];

/** Page views go through the tiny client beacon rather than every render. */
export const PAGE_VIEW_EVENTS = [
  "onboarding_viewed",
  "setup_started",
  "app_opened",
  "feed_opened",
] as const satisfies readonly EventName[];

export type PageViewEvent = (typeof PAGE_VIEW_EVENTS)[number];

export type EventProperties = Record<string, string | number | boolean | null>;

export type EventScope = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  household?: { id: string } | null;
  member?: { id: string } | null;
};

/**
 * Records a product event. This is deliberately best-effort: a missing events
 * migration, a paused project or a network blip must never stop a household
 * from finishing a job.
 */
export async function recordEvent(
  scope: EventScope,
  name: EventName,
  properties: EventProperties = {},
): Promise<void> {
  if (!scope.supabase) return;

  try {
    await scope.supabase.from("events").insert({
      household_id: scope.household?.id ?? null,
      member_id: scope.member?.id ?? null,
      name,
      properties,
    });
  } catch {
    // Analytics is best-effort.
  }
}
