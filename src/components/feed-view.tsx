"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Heart, Loader2, Rss, Share2, Sparkles } from "lucide-react";
import { shareTaskAction, toggleHeartAction } from "@/app/actions/feed";
import { AppEmoji } from "@/components/app-emoji";
import { FairShareSummary, Leaderboard } from "@/components/leaderboard";
import { Avatar, Badge, Button, Card, EmptyState } from "@/components/ui";
import type {
  FeedPost,
  HouseholdMember,
  Room,
  Task,
} from "@/lib/types";
import { cn, formatDateTime } from "@/lib/utils";

function FeedPostCard({
  post,
  member,
  timeZone,
}: {
  post: FeedPost;
  member: HouseholdMember;
  timeZone?: string | null;
}) {
  const [saving, setSaving] = useState(false);
  const [hearts, setHearts] = useState(post.hearts);
  const [heartError, setHeartError] = useState<string | null>(null);
  const hearted = hearts.includes(member.id);

  const heart = () => {
    if (saving) return;

    // Update the heart straight away. The save runs behind it, and a failed
    // save puts the previous state back with a short explanation.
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
    setSaving(true);

    void toggleHeartAction(post.id, nextLiked)
      .then((result) => {
        if (result?.error) {
          setHearts(previous);
          setHeartError(result.error);
        }
      })
      .catch(() => {
        setHearts(previous);
        setHeartError("Could not save that like. Try again.");
      })
      .finally(() => setSaving(false));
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
                {post.member ? "Task summary" : "Houseful recap"}
              </Badge>
            )}
            <span className="text-[11px] text-muted">
              {formatDateTime(post.created_at, timeZone)}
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
              disabled={saving}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-[11.5px] font-semibold transition-colors sm:min-h-9 sm:px-3",
                hearted
                  ? "border-[#e2bfb2] bg-[#f5eae6] text-[#8e4a37]"
                  : "border-line bg-paper text-muted hover:border-seaglass hover:text-deep",
              )}
              aria-pressed={hearted}
            >
              <Heart className={cn("h-3 w-3", hearted && "fill-current")} />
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
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const share = () => {
    if (pending) return;
    setError(null);
    startTransition(async () => {
      const result = await shareTaskAction(task.id);
      if (result?.error) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2 rounded-xl border border-line bg-paper px-3 py-2">
        <span className="text-base">
          <AppEmoji
            emoji={task.room?.emoji ?? "🏠"}
            fallback={
              task.room ? task.room.name.trim().charAt(0).toUpperCase() : "H"
            }
          />
        </span>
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
      {error && (
        <p role="alert" className="px-1 text-[11px] text-[#98543f]">
          {error}
        </p>
      )}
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
  feedShareLabel,
  allTimeTotals,
  contributionPeriod = "week",
  timeZone,
}: {
  posts: FeedPost[];
  member: HouseholdMember;
  members: HouseholdMember[];
  tasks: Task[];
  rooms: Room[];
  shareable: Task[];
  feedShareLabel: string;
  allTimeTotals?: Record<string, { points: number; count: number }>;
  contributionPeriod?: "week" | "all";
  timeZone?: string | null;
}) {
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)]">
      <div className="min-w-0 space-y-3">
        {posts.length === 0 ? (
          <Card className="p-5">
            <EmptyState
              title="The feed is quiet"
              description="Finished tasks and recaps will appear here. Share a task you finished or wait for Houseful's first recap to get it started."
            />
          </Card>
        ) : (
          posts.map((post) => (
            <FeedPostCard
              key={post.id}
              post={post}
              member={member}
              timeZone={timeZone}
            />
          ))
        )}
      </div>

      <div className="min-w-0 space-y-4">
        <Card className="min-w-0 space-y-4 p-4">
          <Leaderboard
            members={members}
            tasks={tasks}
            currentMemberId={member.id}
            allTimeTotals={allTimeTotals}
            embedded
            period={contributionPeriod}
          />
          <div className="border-t border-line" />
          <FairShareSummary
            members={members}
            tasks={tasks}
            rooms={rooms}
            currentMember={member}
            embedded
          />
        </Card>

        <Card className="min-w-0 p-4">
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
                Completed tasks you can share will appear here. Finish a task,
                then share it to the feed.
              </p>
            ) : (
              shareable.map((task) => <ShareRow key={task.id} task={task} />)
            )}
          </div>
          <p className="mt-3 border-t border-line pt-3 text-[10.5px] leading-4 text-muted">
            Your feed sharing: {feedShareLabel.toLowerCase()}. Change this in
            Settings → You &amp; people.
          </p>
        </Card>
      </div>
    </div>
  );
}
