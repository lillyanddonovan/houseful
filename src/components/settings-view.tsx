"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarDays,
  Check,
  Copy,
  Crown,
  KeyRound,
  LayoutGrid,
  Link2,
  Loader2,
  Lock,
  Palette,
  Plus,
  Rss,
  Scale,
  Settings2,
  Shield,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import {
  addChildAction,
  removeMemberAction,
  resetHouseholdAction,
  saveDisplayPreferencesAction,
  saveHouseholdSettingsAction,
  updateMemberRoleAction,
  updateProfileAction,
} from "@/app/actions/household";
import { saveAgreedSplitAction } from "@/app/actions/fairness";
import {
  COMPLETE_POLICY_LABELS,
  CREATE_POLICY_LABELS,
  EDIT_POLICY_LABELS,
  FEED_AUTOPOST_HOURS,
  FEED_AUTOPOST_LABELS,
  FEED_FREQUENCY_LABELS,
  KID_EMOJIS,
  ROLE_META,
} from "@/lib/constants";
import { feedAutopostLabel } from "@/lib/feed";
import type {
  ActionState,
  CompletePolicy,
  CreatePolicy,
  EditPolicy,
  FeedAutopost,
  FeedFrequency,
  Household,
  HouseholdMember,
  HouseholdVacation,
} from "@/lib/types";
import { hasChildMember, isAdmin } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import {
  Avatar,
  Badge,
  Button,
  ButtonLink,
  Card,
  Field,
  inputClass,
  selectClass,
} from "@/components/ui";
import { MemberStylePicker } from "@/components/member-style-picker";
import { ThemeControl } from "@/components/theme-control";
import { TimeAwayCard } from "@/components/time-away-card";

/**
 * Server actions already revalidate the app layout, but the browser router
 * keeps its cached payload until told otherwise. Refreshing on success makes a
 * saved setting visibly stick without a manual reload.
 */
function useRefreshOnSuccess(state: ActionState) {
  const router = useRouter();
  const success = state?.success;
  useEffect(() => {
    if (success) router.refresh();
  }, [success, router]);
}

function InlineMessage({ state }: { state: ActionState }) {
  if (!state?.error && !state?.success) return null;
  return (
    <p
      role="status"
      className={cn(
        "rounded-xl px-3.5 py-2.5 text-[11.5px] leading-5",
        state.error
          ? "bg-[#f7eae5] text-[#98543f]"
          : "bg-[#e7f0ef] text-[#3f6668]",
      )}
    >
      {state.error ?? state.success}
    </p>
  );
}

function ProfileForm({ member }: { member: HouseholdMember }) {
  const [state, formAction, pending] = useActionState(updateProfileAction, null);
  const [emoji, setEmoji] = useState(member.emoji);
  const [color, setColor] = useState(member.color);
  useRefreshOnSuccess(state);

  return (
    <form action={formAction} className="space-y-4">
      <Field label="Your name" htmlFor="profile-name">
        <input
          id="profile-name"
          name="displayName"
          defaultValue={member.display_name}
          required
          maxLength={60}
          className={inputClass}
        />
      </Field>
      <MemberStylePicker
        emoji={emoji}
        onEmojiChange={setEmoji}
        color={color}
        onColorChange={setColor}
      />
      <InlineMessage state={state} />
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Check className="h-4 w-4" />
        )}
        Save my profile
      </Button>
    </form>
  );
}

function PolicyChoices<T extends string>({
  name,
  value,
  onChange,
  labels,
  options,
}: {
  name: string;
  value: T;
  onChange: (value: T) => void;
  labels: Record<T, string>;
  options: T[];
}) {
  return (
    <div className="space-y-1.5">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          className={cn(
            "flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-[12px] transition-all",
            value === option
              ? "border-deep bg-deep text-white"
              : "border-line bg-paper text-deep hover:border-seaglass hover:bg-wash",
          )}
        >
          <span
            className={cn(
              "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
              value === option
                ? "border-white/60 bg-white text-deep"
                : "border-seaglass text-transparent",
            )}
          >
            <Check className="h-2.5 w-2.5" strokeWidth={3} />
          </span>
          <span className="font-medium">{labels[option]}</span>
        </button>
      ))}
      <input type="hidden" name={name} value={value} />
    </div>
  );
}

function HouseholdRules({
  household,
  canManage,
}: {
  household: Household;
  canManage: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    saveHouseholdSettingsAction,
    null,
  );
  const [name, setName] = useState(household.name);
  const [createPolicy, setCreatePolicy] = useState<CreatePolicy>(
    household.task_create_policy,
  );
  const [editPolicy, setEditPolicy] = useState<EditPolicy>(
    household.task_edit_policy,
  );
  const [completePolicy, setCompletePolicy] = useState<CompletePolicy>(
    household.task_complete_policy,
  );
  useRefreshOnSuccess(state);

  if (!canManage) {
    return (
      <div className="space-y-3">
        <div className="flex items-start gap-2.5 rounded-xl bg-wash px-3.5 py-3 text-[11.5px] leading-5 text-muted">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal" />
          These rules are managed by the household admins. Here is how your
          house is set up.
        </div>
        <dl className="space-y-2 text-[12px]">
          <div className="flex items-center justify-between gap-3 rounded-xl bg-wash px-3.5 py-2.5">
            <dt className="text-muted">Adding tasks</dt>
            <dd className="font-medium text-deep">
              {CREATE_POLICY_LABELS[household.task_create_policy]}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl bg-wash px-3.5 py-2.5">
            <dt className="text-muted">Editing tasks</dt>
            <dd className="font-medium text-deep">
              {EDIT_POLICY_LABELS[household.task_edit_policy]}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl bg-wash px-3.5 py-2.5">
            <dt className="text-muted">Completing tasks</dt>
            <dd className="font-medium text-deep">
              {COMPLETE_POLICY_LABELS[household.task_complete_policy]}
            </dd>
          </div>
        </dl>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-5">
      <Field label="Household name" htmlFor="household-name">
        <input
          id="household-name"
          name="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
          maxLength={80}
          className={inputClass}
        />
      </Field>

      <div className="grid gap-5 md:grid-cols-3">
        <div>
          <div className="mb-2 flex items-center gap-1.5">
            <Plus className="h-3.5 w-3.5 text-teal" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
              Who can add tasks
            </p>
          </div>
          <PolicyChoices
            name="task_create_policy"
            value={createPolicy}
            onChange={setCreatePolicy}
            labels={CREATE_POLICY_LABELS}
            options={["everyone", "adults", "admins"]}
          />
        </div>

        <div>
          <div className="mb-2 flex items-center gap-1.5">
            <Settings2 className="h-3.5 w-3.5 text-teal" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
              Who can edit tasks
            </p>
          </div>
          <PolicyChoices
            name="task_edit_policy"
            value={editPolicy}
            onChange={setEditPolicy}
            labels={EDIT_POLICY_LABELS}
            options={["everyone", "creator", "admins"]}
          />
        </div>

        <div>
          <div className="mb-2 flex items-center gap-1.5">
            <Check className="h-3.5 w-3.5 text-teal" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
              Who can complete
            </p>
          </div>
          <PolicyChoices
            name="task_complete_policy"
            value={completePolicy}
            onChange={setCompletePolicy}
            labels={COMPLETE_POLICY_LABELS}
            options={["assignees", "everyone", "admins"]}
          />
        </div>
      </div>

      <InlineMessage state={state} />
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Check className="h-4 w-4" />
        )}
        Save household rules
      </Button>
    </form>
  );
}

function DisplayPreferences({
  household,
  canManage,
  hasKids,
  feedReady,
  displayReady,
}: {
  household: Household;
  canManage: boolean;
  hasKids: boolean;
  feedReady: boolean;
  displayReady: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    saveDisplayPreferencesAction,
    null,
  );
  const [showKids, setShowKids] = useState(household.show_kids_corner ?? true);
  const [feedFrequency, setFeedFrequency] = useState<FeedFrequency>(
    household.feed_frequency ?? "weekly",
  );
  const [feedAutopost, setFeedAutopost] = useState<FeedAutopost>(
    household.feed_autopost ?? "instant",
  );
  const [feedHour, setFeedHour] = useState(() => {
    const hour = household.feed_autopost_hour;
    return Number.isFinite(hour) && FEED_AUTOPOST_HOURS.includes(hour)
      ? hour
      : 18;
  });
  const [fairnessEnabled, setFairnessEnabled] = useState(
    household.fairness_enabled ?? true,
  );
  useRefreshOnSuccess(state);

  if (!feedReady) {
    return (
      <div className="rounded-2xl border border-line bg-wash px-4 py-3.5">
        <p className="text-[11.5px] font-semibold text-deep">
          Display settings need one more database step.
        </p>
        <p className="mt-1 text-[10.5px] leading-4 text-muted">
          Recaps and the kids’ corner switch are stored in the feed migration,
          which has not been applied to this project yet. Everything else keeps
          working in the meantime.
        </p>
        <ButtonLink href="/setup" variant="secondary" size="sm" className="mt-3">
          Open the setup guide
        </ButtonLink>
      </div>
    );
  }

  if (!canManage) {
    return (
      <div className="space-y-3 text-[12px]">
        <div className="flex items-center justify-between gap-3 rounded-xl bg-wash px-3.5 py-2.5">
          <dt className="text-muted">House feed</dt>
          <dd className="font-medium text-deep">
            {FEED_FREQUENCY_LABELS[household.feed_frequency] ?? "Not set up yet"}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-xl bg-wash px-3.5 py-2.5">
          <dt className="text-muted">Finished jobs</dt>
          <dd className="text-right font-medium text-deep">
            {displayReady
              ? feedAutopostLabel(
                  household.feed_autopost ?? "instant",
                  household.feed_autopost_hour ?? 18,
                )
              : "Needs the latest database update"}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-xl bg-wash px-3.5 py-2.5">
          <dt className="text-muted">Fairness &amp; points</dt>
          <dd className="font-medium text-deep">
            {(household.fairness_enabled ?? true) ? "Shown" : "Hidden"}
          </dd>
        </div>
        {hasKids && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-wash px-3.5 py-2.5">
            <dt className="text-muted">Kids’ corner</dt>
            <dd className="font-medium text-deep">
              {household.show_kids_corner ? "Visible" : "Hidden"}
            </dd>
          </div>
        )}
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-5">
      <div>
        <div className="mb-2 flex items-center gap-1.5">
          <Rss className="h-3.5 w-3.5 text-teal" />
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
            House feed recaps
          </p>
        </div>
        <p className="mb-2 text-[10.5px] leading-4 text-muted">
          Houseful posts a recap of what everyone finished and what needs
          attention. Pick how often it appears.
        </p>
        <PolicyChoices
          name="feed_frequency"
          value={feedFrequency}
          onChange={setFeedFrequency}
          labels={FEED_FREQUENCY_LABELS}
          options={["daily", "weekly", "off"]}
        />
      </div>

      {displayReady ? (
        <div>
          <div className="mb-2 flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-teal" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
              When finished jobs reach the feed
            </p>
          </div>
          <p className="mb-2 text-[10.5px] leading-4 text-muted">
            Let each finished job post on its own, gather them into one update a
            day, or keep the feed quiet until someone taps Share.
          </p>
          <PolicyChoices
            name="feed_autopost"
            value={feedAutopost}
            onChange={setFeedAutopost}
            labels={FEED_AUTOPOST_LABELS}
            options={["instant", "daily", "off"]}
          />
          {feedAutopost === "daily" && (
            <div className="mt-3 rounded-xl border border-line bg-wash px-3.5 py-3">
              <label
                htmlFor="feed-autopost-hour"
                className="text-[11px] font-semibold text-deep"
              >
                Daily update time
              </label>
              <p className="mt-0.5 text-[10px] leading-4 text-muted">
                The update appears the first time someone opens the feed after
                this hour, using their local time.
              </p>
              <select
                id="feed-autopost-hour"
                value={feedHour}
                onChange={(event) => setFeedHour(Number(event.target.value))}
                className={cn(selectClass, "mt-2 h-9 text-[12px]")}
              >
                {FEED_AUTOPOST_HOURS.map((hour) => (
                  <option key={hour} value={hour}>
                    {String(hour).padStart(2, "0")}:00
                  </option>
                ))}
              </select>
            </div>
          )}
          <input type="hidden" name="feed_autopost_hour" value={feedHour} />
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-line bg-wash px-4 py-3.5">
          <p className="text-[11.5px] font-semibold text-deep">
            Finished-job posts need one more database step.
          </p>
          <p className="mt-1 text-[10.5px] leading-4 text-muted">
            Your recap frequency saves now. Run the newest Houseful migration to
            turn on per-job posts, daily digests and Share-only mode.
          </p>
          <ButtonLink href="/setup" variant="secondary" size="sm" className="mt-3">
            Open the setup guide
          </ButtonLink>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-wash px-3.5 py-3">
        <div>
          <p className="text-[12px] font-semibold text-deep">Fairness &amp; points</p>
          <p className="mt-0.5 text-[10px] leading-4 text-muted">Show contribution and points. Hide for a simpler, points-free home.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={fairnessEnabled}
          onClick={() => setFairnessEnabled((value) => !value)}
          className={cn(
            "relative h-6 w-11 shrink-0 rounded-full transition-colors",
            fairnessEnabled ? "bg-teal" : "bg-seaglass/70",
          )}
          aria-label="Show fairness and points"
        >
          <span
            className={cn(
              "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-all",
              fairnessEnabled ? "left-[22px]" : "left-0.5",
            )}
          />
        </button>
      </div>

      {hasKids && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-wash px-3.5 py-3">
          <p className="text-[12px] font-semibold text-deep">Kids’ corner</p>
          <button
            type="button"
            role="switch"
            aria-checked={showKids}
            onClick={() => setShowKids((value) => !value)}
            className={cn(
              "relative h-6 w-11 shrink-0 rounded-full transition-colors",
              showKids ? "bg-teal" : "bg-seaglass/70",
            )}
            aria-label="Show kids’ corner"
          >
            <span
              className={cn(
                "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-all",
                showKids ? "left-[22px]" : "left-0.5",
              )}
            />
          </button>
        </div>
      )}

      <input
        type="hidden"
        name="show_kids_corner"
        value={showKids ? "true" : "false"}
      />
      <input
        type="hidden"
        name="fairness_enabled"
        value={fairnessEnabled ? "true" : "false"}
      />

      <InlineMessage state={state} />
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Check className="h-4 w-4" />
        )}
        Save display settings
      </Button>
    </form>
  );
}

function CopyRow({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="rounded-xl border border-line bg-wash px-3.5 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
            {icon}
            {label}
          </p>
          <p className="mt-1 truncate font-mono text-[12.5px] text-deep">
            {value}
          </p>
        </div>
        <button
          type="button"
          onClick={copy}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-paper px-2.5 text-[11px] font-semibold text-deep shadow-sm transition-colors hover:bg-seaglass/40"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-teal" /> Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" /> Copy
            </>
          )}
        </button>
      </div>
    </div>
  );
}

function InviteCard({
  household,
  origin,
}: {
  household: Household;
  origin: string;
}) {
  const inviteLink = origin
    ? `${origin}/login?invite=${household.invite_code}&mode=signup`
    : `/login?invite=${household.invite_code}&mode=signup`;

  return (
    <div className="space-y-3">
      <p className="text-[12px] leading-5 text-muted">
        Share this code so someone can join the house. They will sign in, then
        add themselves to the household during onboarding.
      </p>
      <CopyRow
        label="Invite code"
        value={household.invite_code}
        icon={<KeyRound className="h-3 w-3" />}
      />
      <CopyRow
        label="Invite link"
        value={inviteLink}
        icon={<Link2 className="h-3 w-3" />}
      />
    </div>
  );
}

function MemberRow({
  member,
  viewer,
  isYou,
}: {
  member: HouseholdMember;
  viewer: HouseholdMember;
  isYou: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    updateMemberRoleAction,
    null,
  );
  const [removeState, removeAction, removePending] = useActionState(
    removeMemberAction,
    null,
  );
  useRefreshOnSuccess(state);
  useRefreshOnSuccess(removeState);

  const canEditRole =
    member.role !== "owner" &&
    !isYou &&
    (viewer.role === "owner" || member.role !== "admin");

  const canRemove = member.role !== "owner" && !isYou;

  return (
    <div className="rounded-2xl border border-line bg-paper p-3.5">
      <div className="flex items-center gap-3">
        <Avatar member={member} size="md" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="truncate text-[13px] font-semibold text-deep">
              {member.display_name}
            </p>
            {isYou && (
              <span className="text-[10px] font-medium text-muted">(you)</span>
            )}
            <Badge className={ROLE_META[member.role].badge}>
              {member.role === "owner" && <Crown className="h-3 w-3" />}
              {member.role === "admin" && <Shield className="h-3 w-3" />}
              {ROLE_META[member.role].label}
            </Badge>
            {member.user_id === null && (
              <span className="rounded-full bg-mist px-2 py-0.5 text-[9px] font-medium text-muted">
                no login
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[10.5px] text-muted">
            {ROLE_META[member.role].description}
          </p>
        </div>
      </div>

      {(canEditRole || canRemove) && (
        <div className="mt-3 flex flex-col gap-2 border-t border-line/70 pt-3 sm:flex-row sm:items-center">
          {canEditRole && (
            <form
              action={formAction}
              className="flex flex-1 items-center gap-2"
            >
              <input type="hidden" name="memberId" value={member.id} />
              <select
                name="role"
                defaultValue={
                  member.role === "child" ? "child" : member.role === "admin" ? "admin" : "adult"
                }
                className={cn(selectClass, "h-9 flex-1 text-[12px]")}
                aria-label={`Role for ${member.display_name}`}
              >
                <option value="adult">Adult</option>
                <option value="child">Child</option>
                {viewer.role === "owner" && <option value="admin">Admin</option>}
              </select>
              <Button type="submit" size="sm" variant="soft" disabled={pending}>
                {pending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                Update
              </Button>
            </form>
          )}
          {canRemove && (
            <form
              action={removeAction}
              onSubmit={(event) => {
                if (
                  !window.confirm(
                    `Remove ${member.display_name} from the household?`,
                  )
                ) {
                  event.preventDefault();
                }
              }}
            >
              <input type="hidden" name="memberId" value={member.id} />
              <Button
                type="submit"
                size="sm"
                variant="danger"
                disabled={removePending}
              >
                {removePending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                Remove
              </Button>
            </form>
          )}
        </div>
      )}

      {(state?.error || state?.success || removeState?.error || removeState?.success) && (
        <div className="mt-2 space-y-2">
          <InlineMessage state={state} />
          <InlineMessage state={removeState} />
        </div>
      )}
    </div>
  );
}

function AddChildForm() {
  const [state, formAction, pending] = useActionState(addChildAction, null);
  const [emoji, setEmoji] = useState(KID_EMOJIS[0]);
  const [color, setColor] = useState("#C49552");
  useRefreshOnSuccess(state);

  return (
    <form action={formAction} className="space-y-4">
      <Field label="Child’s name" htmlFor="child-name">
        <input
          key={state?.success ?? "child-name"}
          id="child-name"
          name="displayName"
          required
          maxLength={60}
          placeholder="e.g. Ada"
          className={inputClass}
        />
      </Field>
      <MemberStylePicker
        emoji={emoji}
        onEmojiChange={setEmoji}
        color={color}
        onColorChange={setColor}
        emojis={KID_EMOJIS}
        emojiLabel="Pick their animal"
      />
      <InlineMessage state={state} />
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <UserPlus className="h-4 w-4" />
        )}
        Add kid profile
      </Button>
    </form>
  );
}

function DangerZone({ household }: { household: Household }) {
  const [state, formAction, pending] = useActionState(
    resetHouseholdAction,
    null,
  );
  const [confirmName, setConfirmName] = useState("");
  const matches = confirmName.trim() === household.name;

  return (
    <Card className="border-clay/30 p-5">
      <div className="mb-3 flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#f5eae6] text-clay">
          <AlertTriangle className="h-4 w-4" />
        </span>
        <div>
          <h2 className="font-display text-xl font-medium tracking-[-0.02em] text-deep">
            Start fresh
          </h2>
          <p className="text-[10.5px] text-muted">
            Clear the house and set up the areas again.
          </p>
        </div>
      </div>

      <p className="text-[11.5px] leading-5 text-muted">
        This removes every area, job, feed post and other member from{" "}
        <strong className="font-semibold text-deep">{household.name}</strong>. It
        also resets the rules, time budget and feed preferences. Your login and
        owner profile stay, and you will go straight to area setup.
      </p>

      <form action={formAction} className="mt-4 space-y-3">
        <Field
          label={`Type “${household.name}” to confirm`}
          htmlFor="reset-confirm"
        >
          <input
            id="reset-confirm"
            name="confirmName"
            value={confirmName}
            onChange={(event) => setConfirmName(event.target.value)}
            autoComplete="off"
            className={inputClass}
          />
        </Field>
        <InlineMessage state={state} />
        <Button
          type="submit"
          size="sm"
          variant="danger"
          disabled={pending || !matches}
        >
          {pending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Trash2 className="h-4 w-4" />
          )}
          Reset household
        </Button>
        <p className="text-[10px] leading-4 text-muted">
          This cannot be undone. Completed jobs and points history go with it.
        </p>
      </form>
    </Card>
  );
}

function AgreedSplitCard({
  members,
  canManage,
  fairnessReady,
}: {
  members: HouseholdMember[];
  canManage: boolean;
  fairnessReady: boolean;
}) {
  const adults = members.filter((person) => person.role !== "child");
  const [state, formAction, pending] = useActionState(saveAgreedSplitAction, null);
  const [shares, setShares] = useState<Record<string, string>>(() => {
    const next: Record<string, string> = {};
    for (const adult of adults) {
      next[adult.id] =
        typeof adult.agreed_share_pct === "number" ? String(adult.agreed_share_pct) : "";
    }
    return next;
  });
  useRefreshOnSuccess(state);

  const total = adults.reduce((sum, adult) => {
    const value = shares[adult.id];
    const n = value === "" ? 0 : Number(value);
    return sum + (Number.isFinite(n) ? n : 0);
  }, 0);
  const anySet = adults.some((adult) => (shares[adult.id] ?? "") !== "");

  if (adults.length < 2) {
    return (
      <p className="text-[11.5px] leading-5 text-muted">
        Add another adult to agree on how you’d like to share the household load.
      </p>
    );
  }

  if (!fairnessReady) {
    return (
      <p className="rounded-xl border border-dashed border-seaglass bg-wash/70 px-3.5 py-2.5 text-[11px] leading-5 text-muted">
        The agreed split needs the latest database update. Run the newest Supabase migration to switch it on.
      </p>
    );
  }

  if (!canManage) {
    return (
      <div className="space-y-2">
        {adults.map((adult) => (
          <div key={adult.id} className="flex items-center justify-between gap-3 rounded-xl bg-wash px-3.5 py-2.5 text-[12px]">
            <span className="text-deep">{adult.emoji} {adult.display_name}</span>
            <span className="font-semibold text-deep">
              {typeof adult.agreed_share_pct === "number" ? `${adult.agreed_share_pct}%` : "Not set"}
            </span>
          </div>
        ))}
        <p className="text-[10.5px] leading-4 text-muted">
          This is the split your household agreed feels fair. It’s not a score — it’s a shared expectation you can revisit any time.
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-3">
      <p className="text-[11px] leading-5 text-muted">
        Decide together what feels fair. This doesn’t have to be 50/50 — pick the split that fits your household, and change it when life changes.
      </p>
      {adults.map((adult) => (
        <div key={adult.id} className="flex items-center gap-3">
          <input type="hidden" name="memberId" value={adult.id} />
          <label className="min-w-0 flex-1 text-[12px] font-medium text-deep" htmlFor={`share-${adult.id}`}>
            {adult.emoji} {adult.display_name}
          </label>
          <div className="flex items-center gap-1.5">
            <input
              id={`share-${adult.id}`}
              name={`share_${adult.id}`}
              type="number"
              min={0}
              max={100}
              inputMode="numeric"
              value={shares[adult.id] ?? ""}
              onChange={(e) => setShares((prev) => ({ ...prev, [adult.id]: e.target.value }))}
              placeholder="—"
              className={cn(inputClass, "h-9 w-20 text-center text-[12px]")}
            />
            <span className="text-[12px] text-muted">%</span>
          </div>
        </div>
      ))}
      <div className="flex items-center justify-between rounded-xl bg-wash px-3.5 py-2 text-[11px]">
        <span className="text-muted">Total</span>
        <span className={cn("font-semibold", anySet && total !== 100 ? "text-[#98543f]" : "text-deep")}>
          {anySet ? `${total}%` : "Not set"}
        </span>
      </div>
      <InlineMessage state={state} />
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Save agreed split
        </Button>
        <button
          type="button"
          className="text-[11px] font-medium text-muted underline-offset-2 hover:text-deep hover:underline"
          onClick={() => setShares(Object.fromEntries(adults.map((a) => [a.id, ""])))}
        >
          Clear
        </button>
      </div>
    </form>
  );
}

export function SettingsView({
  household,
  member,
  members,
  origin,
  feedReady,
  displayReady,
  vacations = [],
  vacationsReady = false,
  fairnessReady = false,
}: {
  household: Household;
  member: HouseholdMember;
  members: HouseholdMember[];
  origin: string;
  feedReady: boolean;
  displayReady: boolean;
  vacations?: HouseholdVacation[];
  vacationsReady?: boolean;
  fairnessReady?: boolean;
}) {
  const admin = isAdmin(member);
  const kids = members.filter((person) => person.role === "child");
  const adults = members.filter((person) => person.role !== "child");

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
      <div className="space-y-5">
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-mist text-teal">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-xl font-medium tracking-[-0.02em] text-deep">
                Your profile
              </h2>
              <p className="text-[10.5px] text-muted">
                How you show up around the house.
              </p>
            </div>
          </div>
          <ProfileForm member={member} />
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-mist text-teal">
                <Users className="h-4 w-4" />
              </span>
              <div>
                <h2 className="font-display text-xl font-medium tracking-[-0.02em] text-deep">
                  People
                </h2>
                <p className="text-[10.5px] text-muted">
                  {adults.length} grown-ups · {kids.length}{" "}
                  {kids.length === 1 ? "kid" : "kids"}
                </p>
              </div>
            </div>
            {!admin && (
              <Badge className="bg-mist text-muted">
                <Lock className="h-3 w-3" /> view only
              </Badge>
            )}
          </div>

          <div className="space-y-2">
            {members.map((person) => (
              <MemberRow
                key={person.id}
                member={person}
                viewer={member}
                isYou={person.id === member.id}
              />
            ))}
          </div>

          {admin && (
            <div className="mt-5 rounded-2xl border border-dashed border-seaglass bg-wash/70 p-4">
              <div className="mb-3 flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-paper text-[#7c6744]">
                  <Sparkles className="h-3.5 w-3.5" />
                </span>
                <div>
                  <p className="text-[12.5px] font-semibold text-deep">
                    Add a kid profile
                  </p>
                  <p className="text-[10px] text-muted">
                    No separate login needed.
                  </p>
                </div>
              </div>
              <AddChildForm />
            </div>
          )}
        </Card>
      </div>

      <div className="space-y-5">
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-mist text-teal">
              <Palette className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-xl font-medium tracking-[-0.02em] text-deep">
                Appearance
              </h2>
              <p className="text-[10.5px] text-muted">
                Light, dark, or whatever this device is doing.
              </p>
            </div>
          </div>
          <ThemeControl />
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-mist text-teal">
              <Settings2 className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-xl font-medium tracking-[-0.02em] text-deep">
                Household rules
              </h2>
              <p className="text-[10.5px] text-muted">
                Who can add, change and finish tasks.
              </p>
            </div>
          </div>
          <HouseholdRules household={household} canManage={admin} />
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-mist text-teal">
              <Rss className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-xl font-medium tracking-[-0.02em] text-deep">
                Feed & display
              </h2>
              <p className="text-[10.5px] text-muted">
                Recaps, and what shows up around the app.
              </p>
            </div>
          </div>
          <DisplayPreferences
            household={household}
            canManage={admin}
            hasKids={hasChildMember(members)}
            feedReady={feedReady}
            displayReady={displayReady}
          />
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-mist text-teal">
              <Scale className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-xl font-medium tracking-[-0.02em] text-deep">
                Agreed split
              </h2>
              <p className="text-[10.5px] text-muted">
                What feels fair for your household, in your own words (and numbers).
              </p>
            </div>
          </div>
          <AgreedSplitCard members={members} canManage={admin} fairnessReady={fairnessReady} />
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-mist text-teal">
              <CalendarDays className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-xl font-medium tracking-[-0.02em] text-deep">
                Time away
              </h2>
              <p className="text-[10.5px] text-muted">
                Pause the rhythm for a trip or a quiet week.
              </p>
            </div>
          </div>
          <TimeAwayCard
            vacations={vacations}
            members={members}
            canManage={admin}
            ready={vacationsReady}
          />
        </Card>

        <Card className="p-5">
          <div className="mb-3 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-mist text-teal">
              <LayoutGrid className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-xl font-medium tracking-[-0.02em] text-deep">
                Areas setup
              </h2>
              <p className="text-[10.5px] text-muted">
                Add areas and layer in more jobs.
              </p>
            </div>
          </div>
          <p className="text-[11.5px] leading-5 text-muted">
            The setup wizard stays available after onboarding. Use it to map new
            spaces, rename areas, and pull in the next wave of suggested jobs.
          </p>
          <ButtonLink
            href="/app/setup"
            variant="secondary"
            size="sm"
            className="mt-3"
          >
            Open area setup
            <ArrowUpRight className="h-3.5 w-3.5" />
          </ButtonLink>
        </Card>

        <Card className="overflow-hidden border-0 bg-deep p-5 text-white">
          <div className="mb-3 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-seaglass">
              <UserPlus className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-xl font-medium tracking-[-0.02em]">
                Invite someone
              </h2>
              <p className="text-[10.5px] text-white/80">
                Grow the household when you are ready.
              </p>
            </div>
          </div>
          <div className="[&_p]:text-white/80 [&_.font-mono]:text-white [&_.rounded-xl]:border-white/10 [&_.rounded-xl]:bg-white/10 [&_button]:bg-white [&_button]:text-deep">
            <InviteCard household={household} origin={origin} />
          </div>
        </Card>

        <Card className="p-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-teal">
            A good rule of thumb
          </p>
          <p className="mt-2 text-[12px] leading-6 text-muted">
            Keep task editing open to everyone at first, then tighten it if
            things get messy. Completion is best left to the people assigned, so
            credit and accountability stay honest.
          </p>
        </Card>

        {member.role === "owner" && <DangerZone household={household} />}
      </div>
    </div>
  );
}
