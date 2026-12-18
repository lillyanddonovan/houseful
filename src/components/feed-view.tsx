"use client";

import { useState, useTransition } from "react";
import { Heart, Loader2, Rss, Share2, Sparkles } from "lucide-react";
import { shareTaskAction, toggleHeartAction } from "@/app/actions/feed";
import { FairShareSummary, Leaderboard } from "@/components/leaderboard";
import { Avatar, Badge, Button, Card, EmptyState } from "@/components/ui";
import { feedFrequencyLabel } from "@/lib/feed";
import type {
  FeedFrequency,
  FeedPost,
  HouseholdMember,
  Room,
  Task,
} from "@/lib/types";
import { cn, formatDateTime } from "@/lib/utils";

function FeedPostCard({
  post,
  member,
}: {
  post: FeedPost;
  member: HouseholdMember;
}) {
  const [pending, startTransition] = useTransition();
  const [hearts, setHearts] = useState(post.hearts);
  const [heartError, setHeartError] = useState<string | null>(null);
  const hearted = hearts.includes(member.id);

  const heart = () => {
    if (pending) return;

    // Update the heart straight away so a slow round trip never looks like the
    // like was lost. If the save fails, put the previous state back.
    const previous = hearts;
    const nextLiked = !hearted;
    setHearts((current) =>
      nextLiked
        ? current.includes(member.id)
          ? current
          : [...current, member.id]
        : current.filter((memberId) => memberId !== member.id),
    );
    setHeartError(null);

    startTransition(async () => {
      try {
        const result = await toggleHeartAction(post.id, nextLiked);
        if (result?.error) {
          setHearts(previous);
          setHeartError(result.error);
        }
      } catch {
        setHearts(previous);
        setHeartError("Could not save that like. Try again.");
      }
    });
  };

  return (
    <Card className="p-4">
      <div className="flex items-start gap-3">
        {post.member ? (
          <Avatar member={post.member} size="md" />
        ) : (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-deep text-seaglass">
            <Rss className="h-4 w-4" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-[13px] font-semibold text-deep">
              {post.member?.display_name ?? "Houseful"}
            </p>
            {post.kind === "summary" && (
              <Badge className="bg-mist text-[10.5px] text-teal">
                <Sparkles className="h-2.5 w-2.5" />
                Houseful recap
              </Badge>
            )}
            <span className="text-[11px] text-muted">
              {formatDateTime(post.created_at)}
            </span>
          </div>
          <p className="mt-1 text-[13.5px] font-semibold text-deep">
            {post.title}
          </p>
          {post.body && (
            <p className="mt-1 whitespace-pre-line text-[11.5px] leading-5 text-muted">
              {post.body}
            </p>
          )}

          <div className="mt-2.5 flex items-center gap-3">
            <button
              type="button"
              onClick={heart}
              disabled={pending}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-[11.5px] font-semibold transition-colors sm:min-h-9 sm:px-3",
                hearted
                  ? "border-[#e2bfb2] bg-[#f5eae6] text-[#8e4a37]"
                  : "border-line bg-paper text-muted hover:border-seaglass hover:text-deep",
              )}
              aria-pressed={hearted}
            >
              {pending ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Heart
                  className={cn("h-3 w-3", hearted && "fill-current")}
                />
              )}
              {hearts.length}
            </button>
          </div>
          {heartError && (
            <p role="status" className="mt-1.5 text-[11.5px] text-[#98543f]">
              {heartError}
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}

function ShareRow({ task }: { task: Task }) {
  const [pending, startTransition] = useTransition();

  const share = () => {
    startTransition(async () => {
      await shareTaskAction(task.id);
    });
  };

  return (
    <div className="flex items-center gap-2 rounded-xl border border-line bg-paper px-3 py-2">
      <span className="text-base">{task.room?.emoji ?? "🏠"}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[12px] font-semibold text-deep">
          {task.title}
        </p>
        <p className="text-[10.5px] text-muted">
          {task.room ? task.room.name : "Whole house"} · {task.points} pts
        </p>
      </div>
      <Button type="button" size="sm" variant="soft" onClick={share} disabled={pending}>
        {pending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Share2 className="h-3.5 w-3.5" />
        )}
        Share
      </Button>
    </div>
  );
}

export function FeedView({
  posts,
  member,
  members,
  tasks,
  rooms,
  shareable,
  feedFrequency,
  allTimeTotals,
}: {
  posts: FeedPost[];
  member: HouseholdMember;
  members: HouseholdMember[];
  tasks: Task[];
  rooms: Room[];
  shareable: Task[];
  feedFrequency: FeedFrequency;
  allTimeTotals?: Record<string, { points: number; count: number }>;
}) {
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)]">
      <div className="space-y-3">
        {posts.length === 0 ? (
          <Card className="p-5">
            <EmptyState
              title="The feed is quiet"
              description="Finish a job and share it, or wait for Houseful's first recap."
            />
          </Card>
        ) : (
          posts.map((post) => (
            <FeedPostCard key={post.id} post={post} member={member} />
          ))
        )}
      </div>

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

        <Card className="p-4">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-mist text-teal">
              <Share2 className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-lg font-medium text-deep">
                Share a win
              </h2>
              <p className="text-[11px] text-muted">
                Put something you finished on the feed.
              </p>
            </div>
          </div>
          <div className="mt-3 space-y-2">
            {shareable.length === 0 ? (
              <p className="rounded-xl bg-wash px-3 py-2.5 text-[11.5px] leading-5 text-muted">
                Finish a job to share it here. Completed jobs you can share will
                appear in this list.
              </p>
            ) : (
              shareable.map((task) => <ShareRow key={task.id} task={task} />)
            )}
          </div>
        </Card>

        <Card className="p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-teal">
            <Rss className="h-3 w-3" />
            Recap rhythm
          </p>
          <p className="mt-1.5 text-[11.5px] leading-5 text-muted">
            {feedFrequencyLabel(feedFrequency)}. A recap appears here when the
            rhythm comes around and someone opens the feed. Admins can change
            this in Settings.
          </p>
        </Card>
      </div>
    </div>
  );
}
