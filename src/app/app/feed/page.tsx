import { Suspense } from "react";
import Link from "next/link";
import { headers } from "next/headers";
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
import { startOfWeek } from "@/lib/utils";
import {
  ensureFeedAutopost,
  ensureFeedShares,
  ensureFeedSummary,
} from "@/lib/feed";

export const metadata = { title: "Feed" };

export default function FeedPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Feed"
        title="The small wins, made visible."
        description="Houseful posts a recap on your chosen rhythm, highlights what everyone finished, and shows how the week is spread. Share a job you are proud of and heart the ones that made you smile."
      />
      <Suspense fallback={<FeedLoading />}>
        <FeedContent />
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

async function FeedContent() {
  const { supabase, household, member, members } = await requireHousehold();
  const [tasks, rooms, feedReady, headerList, pointTotals] = await Promise.all([
    getHouseholdTasks(supabase, household.id, {
      doneSince: startOfWeek().toISOString(),
    }),
    getHouseholdRooms(supabase, household.id),
    feedSchemaReady(supabase, household.id),
    headers(),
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

  const timeZone = headerList.get("x-vercel-ip-timezone");
  // Recaps and backfill run after the response so opening the Feed is quick.
  after(async () => {
    await Promise.all([
      ensureFeedAutopost(supabase, household, members, tasks, timeZone),
      ensureFeedSummary(supabase, household, members, tasks),
      ensureFeedShares(supabase, household, tasks, members),
    ]);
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
        feedFrequency={household.feed_frequency}
        allTimeTotals={allTimeTotals}
      />
    </div>
  );
}
