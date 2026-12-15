import type { Household, HouseholdMember, Task } from "@/lib/types";
import type { HouseholdContext } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { shareToFeed, sortByHeat, taskHeat } from "@/lib/utils";

const DAY_MS = 86_400_000;

export function feedIntervalMs(frequency: Household["feed_frequency"]) {
  return frequency === "daily" ? DAY_MS : frequency === "weekly" ? 7 * DAY_MS : 0;
}

export function feedFrequencyLabel(frequency: Household["feed_frequency"]) {
  return frequency === "daily"
    ? "A recap every day"
    : frequency === "weekly"
      ? "A recap every week"
      : "Feed recaps turned off";
}

export function feedAutopostLabel(
  mode: Household["feed_autopost"],
  hour = 18,
) {
  if (mode === "off") return "Only when someone shares a job";
  if (mode === "daily") return `One update a day at ${formatHour(hour)}`;
  return "Each finished job posts as it happens";
}

function formatHour(hour: number) {
  const safe = Math.min(23, Math.max(0, Math.round(hour)));
  return `${String(safe).padStart(2, "0")}:00`;
}

/** The hour of the day in the viewer's timezone, with a server-clock fallback. */
export function hourInTimeZone(timeZone?: string | null) {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timeZone || undefined,
      hour: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date());
    return Number(parts.find((part) => part.type === "hour")?.value);
  } catch {
    return new Date().getHours();
  }
}

function dateKeyInTimeZone(date: Date, timeZone?: string | null) {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timeZone || undefined,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const part = (type: string) =>
      parts.find((entry) => entry.type === type)?.value ?? "";
    return `${part("year")}-${part("month")}-${part("day")}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function summaryIsDue(household: Household, now = new Date()) {
  if (household.feed_frequency === "off") return false;
  if (!household.feed_last_summarised_at) return true;
  const interval = feedIntervalMs(household.feed_frequency);
  return (
    now.getTime() - new Date(household.feed_last_summarised_at).getTime() >=
    interval
  );
}

type SummaryInput = {
  household: Household;
  members: HouseholdMember[];
  tasks: Task[];
  since: string | null;
};

export function buildFeedSummary({
  household,
  members,
  tasks,
  since,
}: SummaryInput) {
  const sinceTime = since ? new Date(since).getTime() : 0;
  const membersById = new Map(members.map((member) => [member.id, member]));

  const done = tasks.filter(
    (task) =>
      task.status === "done" &&
      task.completed_at &&
      new Date(task.completed_at).getTime() >= sinceTime,
  );

  const byMember = new Map<string, { points: number; titles: string[] }>();
  for (const task of done) {
    const memberId =
      task.completed_by ?? task.assignees[0]?.id ?? null;
    if (!memberId) continue;
    const entry = byMember.get(memberId) ?? { points: 0, titles: [] };
    entry.points += task.points;
    if (entry.titles.length < 3) entry.titles.push(task.title);
    byMember.set(memberId, entry);
  }

  const lines: string[] = [];

  if (byMember.size === 0) {
    lines.push(
      "No jobs were marked done this period. No guilt — a quiet house is still a house.",
    );
  } else {
    for (const [memberId, entry] of byMember) {
      const member = membersById.get(memberId);
      const name = member?.display_name ?? "Someone";
      const count = done.filter(
        (task) => (task.completed_by ?? task.assignees[0]?.id) === memberId,
      ).length;
      lines.push(
        `${name} finished ${count} job${count === 1 ? "" : "s"} (${entry.points} pts), including ${entry.titles.join(", ")}.`,
      );
    }
  }

  const open = sortByHeat(tasks.filter((task) => task.status !== "done"));
  const needingAttention = open.slice(0, 3);
  if (needingAttention.length > 0) {
    const labels = needingAttention.map((task) => {
      const room = task.room ? ` (${task.room.name})` : "";
      return `${task.title}${room}`;
    });
    lines.push(`Needs the most attention: ${labels.join("; ")}.`);
  } else {
    lines.push("Nothing is waiting right now. The house is caught up.");
  }

  const title =
    household.feed_frequency === "daily"
      ? `Today at ${household.name}`
      : `This week at ${household.name}`;

  return { title, body: lines.join("\n") };
}

/**
 * Writes a recap post when the household's chosen rhythm has elapsed. The recap
 * is built on the server from completion history and the current task heat, so
 * no AI or manual summary is involved. Called when the feed is opened.
 */
export async function ensureFeedSummary(
  supabase: HouseholdContext["supabase"],
  household: Household,
  members: HouseholdMember[],
  tasks: Task[],
) {
  if (!isSupabaseConfigured() || !supabase) return;
  // A daily auto-post already includes the day's finished jobs, so avoid
  // stacking a second near-identical daily recap on top of it.
  if (
    household.feed_autopost === "daily" &&
    household.feed_frequency === "daily"
  ) {
    return;
  }
  if (!summaryIsDue(household)) return;

  const since =
    household.feed_last_summarised_at ??
    new Date(Date.now() - feedIntervalMs(household.feed_frequency)).toISOString();
  const summary = buildFeedSummary({ household, members, tasks, since });

  const { error } = await supabase.from("feed_posts").insert({
    household_id: household.id,
    member_id: null,
    kind: "summary",
    title: summary.title,
    body: summary.body,
    task_id: null,
    created_by: null,
  });

  if (error) return;

  await supabase.rpc("mark_feed_summarised");
}

function buildCompletionDigest(
  household: Household,
  members: HouseholdMember[],
  tasks: Task[],
  since: string | null,
) {
  const sinceTime = since ? new Date(since).getTime() : 0;
  const membersById = new Map(members.map((member) => [member.id, member]));
  const done = tasks
    .filter(
      (task) =>
        task.status === "done" &&
        task.completed_at &&
        new Date(task.completed_at).getTime() >= sinceTime,
    )
    .sort((a, b) =>
      (a.completed_at ?? "").localeCompare(b.completed_at ?? ""),
    );

  if (done.length === 0) return null;

  const byMember = new Map<string, { points: number; titles: string[] }>();
  for (const task of done) {
    const memberId = task.completed_by ?? task.assignees[0]?.id ?? null;
    if (!memberId) continue;
    const entry = byMember.get(memberId) ?? { points: 0, titles: [] };
    entry.points += task.points;
    entry.titles.push(task.title);
    byMember.set(memberId, entry);
  }

  const lines: string[] = [];
  for (const [memberId, entry] of byMember) {
    const name = membersById.get(memberId)?.display_name ?? "Someone";
    lines.push(
      `${name} finished ${entry.titles.length} job${
        entry.titles.length === 1 ? "" : "s"
      } (${entry.points} pts): ${entry.titles.join(", ")}.`,
    );
  }

  const totalPoints = done.reduce((sum, task) => sum + task.points, 0);
  lines.push(
    `${done.length} job${done.length === 1 ? "" : "s"} · ${totalPoints} pts done today.`,
  );

  return {
    title: `Today at ${household.name}`,
    body: lines.join("\n"),
  };
}

/**
 * When the household chooses a daily update, write one completion digest after
 * the chosen hour. It runs when someone opens the feed, so no cron job or AI
 * service is needed. The request timezone keeps "6pm" close to the viewer's
 * local evening.
 */
export async function ensureFeedAutopost(
  supabase: HouseholdContext["supabase"],
  household: Household,
  members: HouseholdMember[],
  tasks: Task[],
  timeZone?: string | null,
) {
  if (!isSupabaseConfigured() || !supabase) return;
  if (household.feed_autopost !== "daily") return;

  const targetHour = Number.isFinite(household.feed_autopost_hour)
    ? household.feed_autopost_hour
    : 18;
  if (hourInTimeZone(timeZone) < targetHour) return;

  const today = dateKeyInTimeZone(new Date(), timeZone);
  if (
    household.feed_last_autopost_at &&
    dateKeyInTimeZone(new Date(household.feed_last_autopost_at), timeZone) ===
      today
  ) {
    return;
  }

  const since =
    household.feed_last_autopost_at ??
    new Date(Date.now() - DAY_MS).toISOString();
  const digest = buildCompletionDigest(household, members, tasks, since);
  if (!digest) {
    // Nothing was finished. Mark the day so opening the feed does not keep
    // re-checking until tomorrow.
    await supabase.rpc("mark_feed_autoposted");
    return;
  }

  // If the migration's marker RPC is unavailable, this check stops duplicate
  // digests from appearing each time the feed is opened.
  const { data: existing } = await supabase
    .from("feed_posts")
    .select("id")
    .eq("household_id", household.id)
    .eq("kind", "summary")
    .eq("title", digest.title)
    .gte("created_at", new Date(Date.now() - DAY_MS).toISOString())
    .maybeSingle();
  if (existing) {
    await supabase.rpc("mark_feed_autoposted");
    return;
  }

  const { error } = await supabase.from("feed_posts").insert({
    household_id: household.id,
    member_id: null,
    kind: "summary",
    title: digest.title,
    body: digest.body,
    task_id: null,
    created_by: null,
  });

  if (error) return;

  await supabase.rpc("mark_feed_autoposted");
}

/**
 * Makes sure finished jobs show up on the feed. The completion action writes a
 * share post immediately, but older completions (and jobs finished while the
 * feed migration was not applied yet) need a backfill. Only recent jobs that
 * have not opted out are added, and a database error leaves the rest of the
 * feed untouched.
 */
export async function ensureFeedShares(
  supabase: HouseholdContext["supabase"],
  household: Household,
  tasks: Task[],
  members: HouseholdMember[],
) {
  if (!isSupabaseConfigured() || !supabase) return;
  // Instant posting is the only mode that creates one post per finished job.
  // Missing values come from a database that has not run the auto-post
  // migration yet; behave like the original instant default there.
  if ((household.feed_autopost ?? "instant") !== "instant") return;

  const householdId = household.id;
  const done = tasks
    .filter(
      (task) =>
        task.status === "done" &&
        Boolean(task.completed_at) &&
        shareToFeed(task.notes),
    )
    .sort(
      (a, b) =>
        new Date(b.completed_at ?? 0).getTime() -
        new Date(a.completed_at ?? 0).getTime(),
    )
    .slice(0, 20);

  if (done.length === 0) return;

  const { data: existing, error } = await supabase
    .from("feed_posts")
    .select("task_id")
    .eq("household_id", householdId)
    .eq("kind", "share")
    .in(
      "task_id",
      done.map((task) => task.id),
    );

  if (error) return;

  const shared = new Set(
    (existing ?? [])
      .map((row) => row.task_id as string | null)
      .filter((taskId): taskId is string => Boolean(taskId)),
  );
  const membersById = new Map(members.map((member) => [member.id, member]));
  const rows: {
    household_id: string;
    member_id: string;
    kind: "share";
    title: string;
    body: string;
    task_id: string;
    created_by: string | null;
    created_at: string | null;
  }[] = [];

  for (const task of done) {
    if (shared.has(task.id)) continue;

    const creditedId =
      task.completed_by ?? task.assignees[0]?.id ?? null;
    if (!creditedId) continue;

    const credited = membersById.get(creditedId);
    const name = credited?.display_name ?? "Someone";
    rows.push({
      household_id: householdId,
      member_id: creditedId,
      kind: "share",
      title: `${name} finished ${task.title}`,
      body: task.room
        ? `${task.room.emoji} ${task.room.name} · ${task.points} pts`
        : `${task.points} pts`,
      task_id: task.id,
      // Credit the person who finished it so they can remove the post if they
      // later choose to keep the job off the feed.
      created_by: credited?.user_id ?? null,
      // Keep backfilled wins in the order they actually happened instead of
      // stacking every old completion at the top of today's feed.
      created_at: task.completed_at,
    });
  }

  if (rows.length > 0) {
    await supabase.from("feed_posts").insert(rows);
  }
}

/** A tiny helper for the feed cards: who a post belongs to. */
export function feedAuthorName(post: {
  member: HouseholdMember | null;
  title: string;
}) {
  return post.member?.display_name ?? "Houseful";
}

export function feedTaskHeat(task: Task) {
  return taskHeat(task);
}
