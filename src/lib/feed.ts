import type {
  Household,
  HouseholdMember,
  MemberFeedShareMode,
  Task,
} from "@/lib/types";
import type { HouseholdContext } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { shareToFeed, sortByHeat } from "@/lib/utils";

const DAY_MS = 86_400_000;

/**
 * Resolve a member's feed sharing choice, falling back to the old household
 * settings before the per-member preference migration has been applied.
 */
export function memberFeedMode(
  member:
    | Partial<Pick<HouseholdMember, "feed_share_mode">>
    | null
    | undefined,
  household?: Pick<Household, "feed_autopost"> | null,
): MemberFeedShareMode {
  const explicit = member?.feed_share_mode;
  if (explicit === "items" || explicit === "summary" || explicit === "off") {
    return explicit;
  }
  const legacy = household?.feed_autopost ?? "instant";
  if (legacy === "instant") return "items";
  if (legacy === "off") return "off";
  // Legacy daily household digests are handled by ensureFeedAutopost until the
  // per-member preferences migration is applied.
  return "off";
}

export function memberFeedPreferencesReady(members: HouseholdMember[]) {
  return members.some(
    (member) => member.feed_share_mode !== undefined,
  );
}

export function memberFeedShareLabel(
  member: HouseholdMember,
  household?: Pick<Household, "feed_autopost"> | null,
) {
  const mode = memberFeedMode(member, household);
  if (mode === "items") {
    return "Sharing each finished task to the feed";
  }
  if (mode === "summary") {
    const count = Math.min(
      24,
      Math.max(1, Math.round(member.feed_summary_count ?? 1)),
    );
    const period = member.feed_summary_period === "day" ? "day" : "week";
    return `Posting a summary ${count} ${count === 1 ? "time" : "times"} a ${period}`;
  }
  return "Only sharing when you tap Share on a finished task";
}

export function memberSummaryIntervalMs(member: HouseholdMember) {
  const count = Math.min(
    24,
    Math.max(1, Math.round(member.feed_summary_count ?? 1)),
  );
  const base = member.feed_summary_period === "day" ? DAY_MS : 7 * DAY_MS;
  return base / count;
}

function dateTimePartsInTimeZone(date: Date, timeZone?: string | null) {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timeZone || undefined,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
    const part = (type: string) =>
      parts.find((entry) => entry.type === type)?.value ?? "";
    return {
      year: part("year"),
      month: part("month"),
      day: part("day"),
      hour: Number(part("hour")),
      minute: Number(part("minute")),
    };
  } catch {
    return {
      year: String(date.getFullYear()),
      month: String(date.getMonth() + 1).padStart(2, "0"),
      day: String(date.getDate()).padStart(2, "0"),
      hour: date.getHours(),
      minute: date.getMinutes(),
    };
  }
}

/**
 * Calendar slot for a member's chosen summary rhythm. One summary a day lands
 * once per local calendar day, one a week once per Sunday–Saturday week, and
 * multiple summaries split that day/week into evenly sized slots.
 */
export function memberSummarySlotKey(
  member: HouseholdMember,
  date: Date,
  timeZone?: string | null,
) {
  const count = Math.min(
    24,
    Math.max(1, Math.round(member.feed_summary_count ?? 1)),
  );
  const period = member.feed_summary_period === "day" ? "day" : "week";
  const parts = dateTimePartsInTimeZone(date, timeZone);
  const dateKey = `${parts.year}-${parts.month}-${parts.day}`;
  const minutesIntoDay = parts.hour * 60 + parts.minute;

  if (period === "day") {
    const slot = Math.floor((minutesIntoDay * count) / 1440);
    return `${dateKey}#${slot}`;
  }

  const dayDate = new Date(
    Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)),
  );
  const dayOfWeek = dayDate.getUTCDay();
  const weekStart = new Date(dayDate.getTime() - dayOfWeek * DAY_MS);
  const weekStartKey = weekStart.toISOString().slice(0, 10);
  const minutesIntoWeek = dayOfWeek * 1440 + minutesIntoDay;
  const slot = Math.floor((minutesIntoWeek * count) / (7 * 1440));
  return `${weekStartKey}#${slot}`;
}

export function memberSummaryIsDue(
  member: HouseholdMember,
  household: Pick<Household, "feed_autopost"> | null | undefined,
  now = new Date(),
  timeZone?: string | null,
) {
  if (memberFeedMode(member, household) !== "summary") return false;
  if (!member.feed_last_summary_at) return true;
  const last = new Date(member.feed_last_summary_at);
  if (Number.isNaN(last.getTime())) return true;
  if (last.getTime() > now.getTime()) return false;
  return (
    memberSummarySlotKey(member, last, timeZone) !==
    memberSummarySlotKey(member, now, timeZone)
  );
}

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
  if (mode === "off") return "Only when someone shares a task";
  if (mode === "daily") return `One update a day at ${formatHour(hour)}`;
  return "Each finished task posts as it happens";
}

function formatHour(hour: number) {
  const safe = Math.min(23, Math.max(0, Math.round(hour)));
  return `${String(safe).padStart(2, "0")}:00`;
}

/** The hour of the day in the viewer's timezone, with a server-clock fallback. */
export function hourInTimeZone(
  timeZone?: string | null,
  date = new Date(),
) {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timeZone || undefined,
      hour: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
    return Number(parts.find((part) => part.type === "hour")?.value);
  } catch {
    return date.getHours();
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
      "No tasks were marked done this period. No guilt — a quiet house is still a house.",
    );
  } else {
    for (const [memberId, entry] of byMember) {
      const member = membersById.get(memberId);
      const name = member?.display_name ?? "Someone";
      const count = done.filter(
        (task) => (task.completed_by ?? task.assignees[0]?.id) === memberId,
      ).length;
      lines.push(
        `${name} finished ${count} task${count === 1 ? "" : "s"} (${entry.points} pts), including ${entry.titles.join(", ")}.`,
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
    lines.push(`Highest priority: ${labels.join("; ")}.`);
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
      `${name} finished ${entry.titles.length} task${
        entry.titles.length === 1 ? "" : "s"
      } (${entry.points} pts): ${entry.titles.join(", ")}.`,
    );
  }

  const totalPoints = done.reduce((sum, task) => sum + task.points, 0);
  lines.push(
    `${done.length} task${done.length === 1 ? "" : "s"} · ${totalPoints} pts done today.`,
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
/**
 * Whether the household's Houseful daily summary should be generated now.
 * The first run (or a fresh enable that clears the marker) catches up
 * immediately; later days wait until the chosen local update hour.
 */
export function feedAutopostDue(
  household: Pick<
    Household,
    "feed_autopost" | "feed_autopost_hour" | "feed_last_autopost_at"
  >,
  now = new Date(),
  timeZone?: string | null,
) {
  if (household.feed_autopost !== "daily") return false;
  if (!household.feed_last_autopost_at) return true;
  const targetHour = Number.isFinite(household.feed_autopost_hour)
    ? household.feed_autopost_hour
    : 18;
  if (hourInTimeZone(timeZone, now) < targetHour) return false;
  const today = dateKeyInTimeZone(now, timeZone);
  return (
    dateKeyInTimeZone(new Date(household.feed_last_autopost_at), timeZone) !==
    today
  );
}

export async function ensureFeedAutopost(
  supabase: HouseholdContext["supabase"],
  household: Household,
  members: HouseholdMember[],
  tasks: Task[],
  timeZone?: string | null,
) {
  if (!isSupabaseConfigured() || !supabase) return;
  if (!feedAutopostDue(household, new Date(), timeZone)) return;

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

type MemberSummaryInput = {
  household: Household;
  member: HouseholdMember;
  tasks: Task[];
  since: string | null;
};

export function buildMemberFeedSummary({
  household,
  member,
  tasks,
  since,
}: MemberSummaryInput) {
  const sinceTime = since ? new Date(since).getTime() : 0;
  const done = tasks
    .filter(
      (task) =>
        task.status === "done" &&
        task.completed_by === member.id &&
        task.completed_at &&
        new Date(task.completed_at).getTime() >= sinceTime,
    )
    .sort((a, b) =>
      (b.completed_at ?? "").localeCompare(a.completed_at ?? ""),
    );

  if (done.length === 0) return null;

  const name = member.display_name;
  const points = done.reduce((sum, task) => sum + task.points, 0);
  const titles = done.map((task) => task.title);
  const shownTitles =
    titles.length > 5
      ? `${titles.slice(0, 5).join(", ")} and ${titles.length - 5} more`
      : titles.join(", ");
  const lines = [
    `${name} finished ${done.length} task${done.length === 1 ? "" : "s"} (${points} pts): ${shownTitles}.`,
  ];

  const openAssigned = sortByHeat(
    tasks.filter(
      (task) =>
        task.status !== "done" &&
        task.assignees.some((assignee) => assignee.id === member.id),
    ),
  ).slice(0, 3);
  if (openAssigned.length > 0) {
    lines.push(
      `Still on ${name}'s list: ${openAssigned
        .map((task) => `${task.title}${task.room ? ` (${task.room.name})` : ""}`)
        .join("; ")}.`,
    );
  } else {
    lines.push(`Nothing else is open on ${name}'s list right now.`);
  }

  const period =
    member.feed_summary_period === "day" ? "Today" : "This week";
  return {
    title: `${period} for ${name} at ${household.name}`,
    body: lines.join("\n"),
  };
}

/**
 * Writes each member's personal summary once their chosen interval has passed.
 * Members who chose individual sharing or manual sharing are left alone, and
 * an empty period is skipped (but marked) so an inactive list doesn't post
 * noise to the feed.
 */
export async function ensureMemberFeedSummaries(
  supabase: HouseholdContext["supabase"],
  household: Household,
  members: HouseholdMember[],
  tasks: Task[],
  timeZone?: string | null,
) {
  if (!isSupabaseConfigured() || !supabase) return;
  if (!memberFeedPreferencesReady(members)) return;

  const now = new Date();
  for (const member of members) {
    if (memberFeedMode(member, household) !== "summary") continue;
    if (!memberSummaryIsDue(member, household, now, timeZone)) continue;

    const interval = memberSummaryIntervalMs(member);
    const since =
      member.feed_last_summary_at ??
      new Date(now.getTime() - interval).toISOString();
    const summary = buildMemberFeedSummary({
      household,
      member,
      tasks,
      since,
    });

    // Nothing to report in this slot: leave the marker alone so the summary
    // can still go out later in the day/week once something is finished.
    if (!summary) continue;

    const { error } = await supabase.from("feed_posts").insert({
      household_id: household.id,
      // A personal summary belongs to the member it summarises.
      member_id: member.id,
      kind: "summary",
      title: summary.title,
      body: summary.body,
      task_id: null,
      created_by: null,
    });
    if (error) continue;

    await supabase.rpc("mark_feed_member_summary", {
      p_member_id: member.id,
    });
  }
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
  const perMemberReady = memberFeedPreferencesReady(members);
  // Before per-member preferences, instant posting was the only mode that
  // created one post per finished job. Keep that fallback until the migration
  // is applied.
  if (!perMemberReady && (household.feed_autopost ?? "instant") !== "instant") {
    return;
  }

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
    member_id: string | null;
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
    if (perMemberReady && !credited) continue;
    if (memberFeedMode(credited, household) !== "items") continue;
    const name = credited?.display_name ?? "Someone";
    rows.push({
      household_id: householdId,
      // Finished-task shares belong to the person whose win it is.
      member_id: creditedId,
      kind: "share",
      title: `${name} finished ${task.title}`,
      body: task.room
        ? `${task.room.emoji} ${task.room.name} · ${task.points} pts`
        : `${task.points} pts`,
      task_id: task.id,
      created_by: null,
      // Keep backfilled wins in the order they actually happened instead of
      // stacking every old completion at the top of today's feed.
      created_at: task.completed_at,
    });
  }

  if (rows.length > 0) {
    await supabase.from("feed_posts").insert(rows);
  }
}
