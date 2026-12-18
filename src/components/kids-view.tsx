"use client";

import {
  useActionState,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Gift,
  Loader2,
  Plus,
  Sparkles,
  Star,
  Trash2,
  Trophy,
} from "lucide-react";
import { completeTaskAction } from "@/app/actions/tasks";
import {
  addRewardAction,
  claimRewardAction,
  deleteRewardAction,
} from "@/app/actions/rewards";
import {
  Avatar,
  Button,
  ButtonLink,
  EmptyState,
  ProgressBar,
  attentionTone,
  inputClass,
  selectClass,
} from "@/components/ui";
import {
  CATEGORY_META,
  KID_CATEGORY_EMOJI,
  REWARD_EMOJIS,
  REWARD_PRESETS,
} from "@/lib/constants";
import {
  cleanNotes,
  cn,
  firstName,
  formatPoints,
  isCompletedThisWeek,
  startOfWeek,
  taskHeat,
} from "@/lib/utils";
import type { HouseholdMember, KidReward, Task } from "@/lib/types";

const STAR_GOAL = 60;

function KidChoreCard({
  task,
  kid,
  actor,
  onDone,
  onError,
}: {
  task: Task;
  kid: HouseholdMember;
  actor: HouseholdMember;
  onDone: () => void;
  onError: (message: string) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [celebrated, setCelebrated] = useState(false);
  const category = CATEGORY_META[task.category];
  const heat = taskHeat(task);
  const tone = attentionTone(heat.score);
  const isDone = task.status === "done";

  const markDone = () => {
    startTransition(async () => {
      const result = await completeTaskAction(
        task.id,
        actor.id === kid.id ? undefined : kid.id,
      );
      if (result?.error) {
        onError(result.error);
        return;
      }
      setCelebrated(true);
      router.refresh();
      window.setTimeout(onDone, 650);
    });
  };

  return (
    <article
      className={cn(
        "group relative overflow-hidden rounded-[26px] border bg-paper p-4 shadow-soft transition-all",
        isDone
          ? "border-seaglass/60 bg-wash"
          : heat.score >= 65
            ? "border-[#e6c9bc]"
            : "border-line hover:-translate-y-0.5 hover:border-seaglass",
      )}
    >
      <div
        className={cn(
          "flex h-14 w-14 items-center justify-center rounded-2xl text-2xl",
          category.tint,
        )}
        aria-hidden="true"
      >
        {KID_CATEGORY_EMOJI[task.category] ?? category.emoji}
      </div>

      <div className="mt-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-teal">
          {category.label}
        </p>
        <h3
          className={cn(
            "mt-1 text-[15px] font-semibold leading-snug text-deep",
            isDone && "text-muted line-through decoration-seaglass",
          )}
        >
          {task.title}
        </h3>
        {cleanNotes(task.notes) && !isDone && (
          <p className="mt-1.5 line-clamp-2 text-[11.5px] leading-5 text-muted">
            {cleanNotes(task.notes)}
          </p>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2">
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold",
            heat.score >= 65 && !isDone
              ? "bg-[#f7eae5] text-[#8e4a37]"
              : "bg-[#f6f0e3] text-[#7c6744]",
          )}
        >
          <Star className="h-3 w-3 fill-[#d3a35d] text-[#d3a35d]" />
          {task.points} stars
        </span>
        {!isDone && (
          <span className={cn("text-[11px] font-semibold", tone.text)}>
            {heat.label}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={markDone}
        disabled={pending || isDone}
        className={cn(
          "mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-[13px] font-semibold transition-all",
          isDone
            ? "bg-[#e7f0ef] text-[#3f6668]"
            : "bg-deep text-white hover:bg-ink active:translate-y-px",
        )}
      >
        {isDone ? (
          <>
            <Star
              className={cn(
                "h-4 w-4 fill-[#d3a35d] text-[#d3a35d]",
                celebrated && "animate-star",
              )}
            />
            All done
          </>
        ) : pending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Doing it…
          </>
        ) : (
          <>
            <Check className="h-4 w-4" strokeWidth={2.6} />
            I did it!
          </>
        )}
      </button>
    </article>
  );
}

function RewardShelf({
  kid,
  rewards,
  available,
  canManage,
  ready,
  onError,
}: {
  kid: HouseholdMember;
  rewards: KidReward[];
  available: number;
  canManage: boolean;
  ready: boolean;
  onError: (message: string) => void;
}) {
  const router = useRouter();
  const [addState, addAction, addPending] = useActionState(addRewardAction, null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [pendingAction, startTransition] = useTransition();
  const [presetKey, setPresetKey] = useState("0");
  const [title, setTitle] = useState<string>(REWARD_PRESETS[0].title);
  const [emoji, setEmoji] = useState<string>(REWARD_PRESETS[0].emoji);
  const [stars, setStars] = useState<number>(REWARD_PRESETS[0].stars);

  useEffect(() => {
    if (addState?.success) router.refresh();
  }, [addState, router]);

  if (!ready) {
    if (!canManage) return null;
    return (
      <div className="mt-6 rounded-2xl border border-dashed border-seaglass bg-wash/70 px-4 py-3 text-[11px] leading-5 text-muted">
        The prize shelf needs the latest database update. An admin can run the
        newest Supabase migration to switch it on.
      </div>
    );
  }

  const choosePreset = (value: string) => {
    setPresetKey(value);
    if (value === "custom") {
      setTitle("");
      return;
    }
    const preset = REWARD_PRESETS[Number(value)];
    if (preset) {
      setTitle(preset.title);
      setEmoji(preset.emoji);
      setStars(preset.stars);
    }
  };

  const claim = (rewardId: string) => {
    setPendingId(rewardId);
    startTransition(async () => {
      const result = await claimRewardAction(rewardId);
      setPendingId(null);
      if (result?.error) {
        onError(result.error);
        return;
      }
      router.refresh();
    });
  };

  const remove = (rewardId: string) => {
    if (!window.confirm("Remove this prize from the shelf?")) return;
    setPendingId(rewardId);
    startTransition(async () => {
      const result = await deleteRewardAction(rewardId);
      setPendingId(null);
      if (result?.error) {
        onError(result.error);
        return;
      }
      router.refresh();
    });
  };

  return (
    <section className="mt-6" aria-labelledby="prize-shelf-title">
      <div className="mb-3 flex items-center justify-between">
        <h2
          id="prize-shelf-title"
          className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.16em] text-muted"
        >
          <Gift className="h-3.5 w-3.5 text-teal" />
          Prize shelf
        </h2>
        <span className="text-[10px] text-muted">
          {formatPoints(available)} stars available
        </span>
      </div>

      {rewards.length === 0 ? (
        <p className="rounded-2xl bg-mist/60 px-4 py-3 text-[11.5px] leading-5 text-muted">
          {canManage
            ? `Pick a prize for ${firstName(kid.display_name)}. When the jar has enough stars, hand it out together.`
            : "No prizes on the shelf yet. A grown-up can add one."}
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rewards.map((reward) => {
            const claimed = Boolean(reward.claimed_at);
            const progress = claimed
              ? 100
              : Math.min(100, (available / reward.stars) * 100);
            const readyToClaim = !claimed && available >= reward.stars;
            const busy = pendingAction && pendingId === reward.id;
            return (
              <article
                key={reward.id}
                className={cn(
                  "rounded-2xl border p-3.5",
                  claimed
                    ? "border-seaglass/60 bg-wash"
                    : readyToClaim
                      ? "border-[#eadfc8] bg-[#fbf7ee]"
                      : "border-line bg-paper",
                )}
              >
                <div className="flex items-start gap-3">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-paper text-xl"
                    aria-hidden="true"
                  >
                    {reward.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold leading-snug text-deep">
                      {reward.title}
                    </p>
                    <p className="mt-0.5 text-[10.5px] text-muted">
                      {reward.stars} stars
                      {claimed ? " · claimed" : readyToClaim ? " · ready" : ""}
                    </p>
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => remove(reward.id)}
                      disabled={busy}
                      aria-label={`Remove ${reward.title}`}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted transition-colors hover:bg-[#f5eae6] hover:text-clay"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <ProgressBar
                  value={progress}
                  className="mt-3 h-1.5"
                  barClassName={
                    claimed
                      ? "bg-seaglass"
                      : readyToClaim
                        ? "bg-[#d3a35d]"
                        : undefined
                  }
                  label={`Progress towards ${reward.title}`}
                />

                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="text-[10px] text-muted">
                    {claimed
                      ? "Handed out"
                      : readyToClaim
                        ? "Ready when you are"
                        : `${Math.max(0, reward.stars - available)} more stars`}
                  </span>
                  {canManage && !claimed && (
                    <Button
                      type="button"
                      size="sm"
                      variant={readyToClaim ? "accent" : "soft"}
                      disabled={!readyToClaim || busy}
                      onClick={() => claim(reward.id)}
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Star className="h-3.5 w-3.5" />
                      )}
                      Claim
                    </Button>
                  )}
                  {claimed && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-teal">
                      <Check className="h-3 w-3" /> Done
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {canManage && (
        <details className="mt-3 rounded-2xl border border-dashed border-seaglass bg-wash/70">
          <summary className="cursor-pointer px-4 py-3 text-[12px] font-semibold text-deep">
            <span className="inline-flex items-center gap-1.5">
              <Plus className="h-3.5 w-3.5 text-teal" />
              Add a prize for {firstName(kid.display_name)}
            </span>
          </summary>
          <form action={addAction} className="space-y-3 px-4 pb-4">
            <input type="hidden" name="memberId" value={kid.id} />
            <input type="hidden" name="emoji" value={emoji} />

            <label className="block text-[11px] font-semibold text-muted">
              Pick a favorite
              <select
                value={presetKey}
                onChange={(event) => choosePreset(event.target.value)}
                className={cn(selectClass, "mt-1 h-9 text-[12px]")}
              >
                {REWARD_PRESETS.map((preset, index) => (
                  <option key={preset.title} value={String(index)}>
                    {preset.emoji} {preset.title} · {preset.stars} stars
                  </option>
                ))}
                <option value="custom">Something else…</option>
              </select>
            </label>

            <label className="block text-[11px] font-semibold text-muted">
              Prize name
              <input
                name="title"
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                  setPresetKey("custom");
                }}
                placeholder="e.g. Choose Friday dinner"
                maxLength={80}
                required
                className={cn(inputClass, "mt-1 h-9 text-[12px]")}
              />
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <label className="text-[11px] font-semibold text-muted">
                Stars needed
                <input
                  type="number"
                  name="stars"
                  min={1}
                  max={10000}
                  value={stars}
                  onChange={(event) => setStars(Number(event.target.value))}
                  className={cn(inputClass, "mt-1 h-9 w-24 text-[12px]")}
                />
              </label>
              <div>
                <p className="text-[11px] font-semibold text-muted">Icon</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {REWARD_EMOJIS.map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setEmoji(value)}
                      aria-label={`Use ${value}`}
                      aria-pressed={emoji === value}
                      className={cn(
                        "flex h-11 w-11 items-center justify-center rounded-xl text-base transition-colors sm:h-9 sm:w-9 sm:rounded-lg sm:text-sm",
                        emoji === value
                          ? "bg-teal text-white"
                          : "bg-paper hover:bg-mist",
                      )}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {addState?.error && (
              <p role="alert" className="text-[11px] text-[#98543f]">
                {addState.error}
              </p>
            )}
            {addState?.success && (
              <p role="status" className="text-[11px] text-teal">
                {addState.success}
              </p>
            )}

            <Button type="submit" size="sm" disabled={addPending}>
              {addPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              Add prize
            </Button>
          </form>
        </details>
      )}
    </section>
  );
}

export function KidsView({
  kids,
  tasks,
  actor,
  rewards = [],
  rewardsReady = false,
  allTimeTotals,
}: {
  kids: HouseholdMember[];
  tasks: Task[];
  actor: HouseholdMember;
  rewards?: KidReward[];
  rewardsReady?: boolean;
  allTimeTotals?: Record<string, { points: number; count: number }>;
}) {
  const [selectedId, setSelectedId] = useState(kids[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const canManage = actor.role !== "child";

  const selectedKid =
    kids.find((kid) => kid.id === selectedId) ?? kids[0] ?? null;

  const kidTasks = useMemo(() => {
    if (!selectedKid) return [];
    return tasks
      .filter((task) =>
        task.assignees.some((member) => member.id === selectedKid.id),
      )
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === "done" ? 1 : -1;
        if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
        if (a.due_date) return -1;
        if (b.due_date) return 1;
        return b.points - a.points;
      });
  }, [tasks, selectedKid]);

  const weekStart = startOfWeek();
  const kidStats = useMemo(() => {
    const map = new Map<string, { week: number; total: number; count: number }>();
    for (const kid of kids) {
      const done = tasks.filter(
        (task) => task.status === "done" && task.completed_by === kid.id,
      );
      const allTime = allTimeTotals?.[kid.id];
      map.set(kid.id, {
        week: done
          .filter((task) => isCompletedThisWeek(task, weekStart))
          .reduce((sum, task) => sum + task.points, 0),
        total: allTime ? allTime.points : done.reduce((sum, task) => sum + task.points, 0),
        count: allTime ? allTime.count : done.length,
      });
    }
    return map;
  }, [kids, tasks, weekStart, allTimeTotals]);

  if (kids.length === 0) {
    return (
      <EmptyState
        icon={<Sparkles className="h-6 w-6" />}
        title="No little helpers yet"
        description="Add a child profile in Settings to give them their own playful chore screen, star points and a sense of helping out."
        action={
          <ButtonLink href="/app/settings" variant="primary">
            Add a kid profile
          </ButtonLink>
        }
      />
    );
  }

  if (!selectedKid) return null;

  const openChores = kidTasks.filter((task) => task.status !== "done");
  const doneChores = kidTasks.filter((task) => task.status === "done");
  const selectedStats = kidStats.get(selectedKid.id) ?? {
    week: 0,
    total: 0,
    count: 0,
  };
  const goalProgress = Math.min(100, (selectedStats.week / STAR_GOAL) * 100);
  const kidRewards = rewards.filter(
    (reward) => reward.member_id === selectedKid.id,
  );
  const spent = rewards
    .filter(
      (reward) =>
        reward.member_id === selectedKid.id && Boolean(reward.claimed_at),
    )
    .reduce((sum, reward) => sum + reward.stars, 0);
  const availableStars = Math.max(0, selectedStats.total - spent);

  return (
    <div>
      <div className="mb-6 flex gap-2 overflow-x-auto scrollbar-none">
        {kids.map((kid) => {
          const stats = kidStats.get(kid.id) ?? { week: 0, total: 0, count: 0 };
          const active = kid.id === selectedKid.id;
          return (
            <button
              key={kid.id}
              type="button"
              onClick={() => {
                setSelectedId(kid.id);
                setError(null);
              }}
              className={cn(
                "flex shrink-0 items-center gap-3 rounded-2xl border p-2.5 pr-4 text-left transition-all",
                active
                  ? "border-deep bg-deep text-white shadow-soft"
                  : "border-line bg-paper text-deep hover:border-seaglass",
              )}
            >
              <span className="relative">
                <Avatar member={kid} size="lg" ring={active} />
                <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#f6f0e3] text-[10.5px] font-bold text-[#7c6744] ring-2 ring-paper">
                  {stats.week}
                </span>
              </span>
              <span>
                <span className="block text-[13px] font-semibold">
                  {firstName(kid.display_name)}
                </span>
                <span
                  className={cn(
                    "block text-[10px]",
                    active ? "text-white/80" : "text-muted",
                  )}
                >
                  {stats.total} stars all-time
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-start justify-between gap-3 rounded-xl bg-[#f7eae5] px-4 py-3 text-[12px] text-[#98543f]"
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}

      <div className="relative overflow-hidden rounded-[28px] bg-deep p-5 text-white shadow-lift sm:p-6">
        <div
          className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-seaglass/25 blur-2xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-16 left-1/3 h-40 w-40 rounded-full bg-teal/30 blur-2xl"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Avatar member={selectedKid} size="xl" />
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-seaglass">
                {firstName(selectedKid.display_name)}’s corner
              </p>
              <p className="mt-1 font-display text-3xl font-medium leading-none tracking-[-0.03em]">
                {selectedStats.total}
                <span className="ml-1.5 text-sm font-sans font-medium text-white/90">
                  stars
                </span>
              </p>
              <p className="mt-1 text-[11.5px] text-white/90">
                {selectedStats.count} {selectedStats.count === 1 ? "chore" : "chores"} finished
                so far
              </p>
            </div>
          </div>

          <div className="w-full max-w-xs rounded-2xl border border-white/10 bg-black/20 p-4 backdrop-blur-sm">
            <div className="flex items-center justify-between text-[11px] text-white">
              <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-[0.12em]">
                <Trophy className="h-3.5 w-3.5 text-[#f0d29a]" aria-hidden="true" />
                This week
              </span>
              <span>
                {selectedStats.week}/{STAR_GOAL} stars
              </span>
            </div>
            <progress
              className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full appearance-none [&::-webkit-progress-bar]:bg-white/15 [&::-webkit-progress-value]:bg-[#f0d29a] [&::-moz-progress-bar]:bg-[#f0d29a]"
              value={goalProgress}
              max={100}
            />
            <p className="mt-2 text-[11px] leading-4 text-white/90">
              {goalProgress >= 100
                ? "Star goal smashed. Very proud of you."
                : `${formatPoints(STAR_GOAL - selectedStats.week)} more stars to fill the jar this week.`}
            </p>
          </div>
        </div>
      </div>

      <RewardShelf
        kid={selectedKid}
        rewards={kidRewards}
        available={availableStars}
        canManage={canManage}
        ready={rewardsReady}
        onError={setError}
      />

      {openChores.length === 0 && doneChores.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={<Star className="h-6 w-6" />}
            title="No jobs here right now"
            description={`Nothing is assigned to ${firstName(selectedKid.display_name)} at the moment. Add a chore from your areas to get them started.`}
            action={
              <ButtonLink href="/app/areas" variant="secondary">
                Go to the areas
              </ButtonLink>
            }
          />
        </div>
      ) : (
        <div className="mt-6">
          {openChores.length > 0 && (
            <>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[12px] font-semibold uppercase tracking-[0.16em] text-muted">
                  Chores to do
                </h2>
                <span className="text-[10px] text-muted">
                  {openChores.reduce((sum, task) => sum + task.points, 0)} stars
                  waiting
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {openChores.map((task) => (
                  <KidChoreCard
                    key={task.id}
                    task={task}
                    kid={selectedKid}
                    actor={actor}
                    onDone={() => setError(null)}
                    onError={setError}
                  />
                ))}
              </div>
            </>
          )}

          {doneChores.length > 0 && (
            <div className="mt-7">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[12px] font-semibold uppercase tracking-[0.16em] text-muted">
                  Star jar
                </h2>
                <span className="text-[10px] text-muted">
                  {doneChores.length} finished
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {doneChores.map((task) => (
                  <KidChoreCard
                    key={task.id}
                    task={task}
                    kid={selectedKid}
                    actor={actor}
                    onDone={() => setError(null)}
                    onError={setError}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <p className="mt-8 rounded-2xl bg-mist/60 px-4 py-3 text-center text-[11px] text-muted">
        Grown-ups can tap “I did it!” for a child and the stars still go to the
        child. Little wins count.
      </p>
    </div>
  );
}
