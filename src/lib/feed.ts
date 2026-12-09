import type { Household, HouseholdMember, Task } from "@/lib/types";
import type { HouseholdContext } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { sortByHeat, taskHeat } from "@/lib/utils";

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
      const room = task.room ? `${task.room.name}: ` : "";
      return `${room}${task.title}`;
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
