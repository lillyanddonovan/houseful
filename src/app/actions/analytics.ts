"use server";

import {
  PAGE_VIEW_EVENTS,
  recordEvent,
  type PageViewEvent,
} from "@/lib/analytics";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

/**
 * One small server action for page-level events. The client beacon dedupes per
 * tab per day, and this writes through the signed-in Supabase client so no
 * separate analytics key or in-app tracker is needed.
 */
export async function trackPageViewAction(
  event: PageViewEvent,
): Promise<void> {
  if (!isSupabaseConfigured()) return;
  if (!PAGE_VIEW_EVENTS.includes(event)) return;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: member } = await supabase
    .from("household_members")
    .select("id, household_id")
    .eq("user_id", user.id)
    .maybeSingle();

  await recordEvent(
    {
      supabase,
      household: member ? { id: member.household_id as string } : null,
      member: member ? { id: member.id as string } : null,
    },
    event,
  );
}
