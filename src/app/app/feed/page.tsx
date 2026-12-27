import { Suspense } from "react";
import Link from "next/link";
import { after } from "next/server";
import { ArrowRight, Database } from "lucide-react";
import { FeedView } from "@/components/feed-view";
import { FairShareSummary, Leaderboard } from "@/components/leaderboard";
import { PageTracker } from "@/components/page-tracker";
import { ButtonLink, Card, PageHeader } from "@/components/ui";
import { requireHousehold } from "@/lib/auth";
import {
  feedSchemaReady,
  getHouseholdFeed,
  getHouseholdMemberPoints,
  getHouseholdRooms,
  getHouseholdTasks,
} from "@/lib/data";
import { getViewerTimeZone } from "@/lib/request-time-zone";
import { startOfWeekInTimeZone } from "@/lib/time-zone";
import {
  ensureFeedAutopost,
  ensureFeedShares,
  ensureFeedSummary,
  ensureMemberFeedSummaries,
  memberFeedPreferencesReady,
  memberFeedShareLabel,
} from "@/lib/feed";

export const metadata = { title: "Feed" };

export default async function FeedPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const params = await searchParams;
  const period: "week" | "all" = params.period === "all" ? "all" : "week";
  return (
    <div>
      <PageHeader
        eyebrow="Feed"
        title="The small wins, made visible."
      />
      <Suspense fallback={<FeedLoading />}>
        <FeedContent period={period} />
      </Suspense>
    </div>
  );
}

function FeedLoading() {
  return (
    <div role="status" aria-live="polite" className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)]">
      <div className="space-y-3 animate-pulse" aria-hidden="true">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="h-32 rounded-[22px] border border-line bg-paper shadow-soft" />
        ))}
      </div>
      <div className="space-y-4 animate-pulse" aria-hidden="true">
        <div className="h-64 rounded-[22px] border border-line bg-paper shadow-soft" />
        <div className="h-48 rounded-[22px] border border-line bg-paper shadow-soft" />
      </div>
      <span className="sr-only">Loading the feed…</span>
    </div>
  );
}

async function FeedContent({ period }: { period: "week" | "all" }) {
  const { supabase, household, member, members } = await requireHousehold();
  const timeZone = await getViewerTimeZone();
  const weekStart = startOfWeekInTimeZone(new Date(), timeZone);
  const feedSince = new Date(
    weekStart.getTime() - 7 * 86_400_000,
  ).toISOString();
  const [tasks, rooms, feedReady, pointTotals] = await Promise.all([
    getHouseholdTasks(supabase, household.id, {
      // Personal summaries can look back a full week between runs; weekly
      // leaderboard/split figures still filter to the current week below.
      doneSince: feedSince,
    }),
    getHouseholdRooms(supabase, household.id),
    feedSchemaReady(supabase, household.id),
    getHouseholdMemberPoints(supabase, household.id),
  ]);
  const allTimeTotals = Object.fromEntries(pointTotals);

  if (!feedReady) {
    return (
      <div>
        <PageTracker event="feed_opened" />
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)]">
          <Card className="p-6">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-mist text-teal">
              <Database className="h-5 w-5" />
            </span>
            <h2 className="mt-3 font-display text-xl font-medium tracking-[-0.02em] text-deep">
              The feed is not switched on yet.
            </h2>
            <p className="mt-1.5 max-w-lg text-[12px] leading-5 text-muted">
              Everything else in the house is working. The feed, hearts and
              display settings need one more database file added to Supabase —
              the feed migration:
            </p>
            <code className="mt-2 block w-fit rounded bg-wash px-2 py-1 font-mono text-[11px] text-deep">
              supabase/migrations/20261209000000_houseful_feed.sql
            </code>
            <p className="mt-2 max-w-lg text-[11px] leading-5 text-muted">
              Until then, the contribution list and the fair-share summary below
              are still live, and nothing is lost.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <ButtonLink href="/setup" size="sm">
                Open the setup guide
                <ArrowRight className="h-3.5 w-3.5" />
              </ButtonLink>
              <Link
                href="/app"
                className="text-[11px] font-semibold text-teal hover:underline"
              >
                Back to home
              </Link>
            </div>
          </Card>

          <div className="space-y-4">
            <Leaderboard
              members={members}
              tasks={tasks}
              currentMemberId={member.id}
              allTimeTotals={allTimeTotals}
              period={period}
            />
            <FairShareSummary
              members={members}
              tasks={tasks}
              rooms={rooms}
              currentMember={member}
            />
          </div>
        </div>
      </div>
    );
  }

  const perMemberFeedReady = memberFeedPreferencesReady(members);
  // Sharing and summaries run after the response so opening the Feed is quick.
  after(async () => {
    const jobs: Promise<void>[] = [
      ensureFeedShares(supabase, household, tasks, members),
      // The optional Houseful daily summary can run alongside each member's
      // own sharing choice; it posts as Houseful rather than as a person.
      ensureFeedAutopost(supabase, household, members, tasks, timeZone),
    ];
    if (perMemberFeedReady) {
      jobs.push(
        ensureMemberFeedSummaries(
          supabase,
          household,
          members,
          tasks,
          timeZone,
        ),
      );
    } else {
      jobs.push(ensureFeedSummary(supabase, household, members, tasks));
    }
    await Promise.all(jobs);
  });

  const posts = await getHouseholdFeed(supabase, household.id);
  const sharedTaskIds = new Set(
    posts
      .map((post) => post.task_id)
      .filter((taskId): taskId is string => Boolean(taskId)),
  );

  const shareable = tasks
    .filter(
      (task) => task.status === "done" && task.completed_by === member.id,
    )
    .filter((task) => !sharedTaskIds.has(task.id))
    .slice(0, 6);

  return (
    <div>
      <PageTracker event="feed_opened" />
      <FeedView
        posts={posts}
        member={member}
        members={members}
        tasks={tasks}
        rooms={rooms}
        shareable={shareable}
        feedShareLabel={memberFeedShareLabel(member, household)}
        allTimeTotals={allTimeTotals}
        contributionPeriod={period}
        timeZone={timeZone}
      />
    </div>
  );
}
