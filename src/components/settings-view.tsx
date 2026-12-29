"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarDays,
  Check,
  Copy,
  KeyRound,
  LayoutGrid,
  Link2,
  Loader2,
  Lock,
  LogOut,
  Palette,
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
  saveFeedPreferencesAction,
  saveHouseholdSettingsAction,
  setHouseholdSummaryEnabledAction,
  updateMemberRoleAction,
  updateProfileAction,
} from "@/app/actions/household";
import { saveAgreedSplitAction } from "@/app/actions/fairness";
import {
  COMPLETE_POLICY_LABELS,
  CREATE_POLICY_LABELS,
  EDIT_POLICY_LABELS,
  KID_EMOJIS,
  ROLE_META,
} from "@/lib/constants";
import type {
  CompletePolicy,
  CreatePolicy,
  EditPolicy,
  Household,
  HouseholdMember,
  HouseholdVacation,
  MemberFeedShareMode,
  MemberFeedSummaryPeriod,
} from "@/lib/types";
import { hasChildMember, isAdmin } from "@/lib/permissions";
import {
  useSharedDeviceMode,
  writeSharedDevicePreference,
} from "@/lib/use-shared-device";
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
import { AppEmoji } from "@/components/app-emoji";
import { TimeAwayCard } from "@/components/time-away-card";
import { SaveFeedback, useRefreshOnSave } from "@/components/settings-feedback";
import type { ThemeChoice } from "@/lib/theme";

function ProfileForm({ member }: { member: HouseholdMember }) {
  const [state, formAction, pending] = useActionState(updateProfileAction, null);
  const [emoji, setEmoji] = useState(member.emoji);
  const [color, setColor] = useState(member.color);
  useRefreshOnSave(state);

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
      <SaveFeedback state={state} />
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

function InlinePolicySelect<T extends string>({
  name,
  label,
  value,
  onChange,
  labels,
  options,
}: {
  name: string;
  label: string;
  value: T;
  onChange: (value: T) => void;
  labels: Record<T, string>;
  options: T[];
}) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-xl border border-line bg-wash/60 px-3 py-2">
      <span className="text-[11.5px] font-medium text-deep">{label}</span>
      <select
        name={name}
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
        className="h-9 max-w-[60%] rounded-lg border border-line bg-paper px-2 text-[11.5px] font-medium text-deep focus:border-teal focus:outline-none"
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {labels[option]}
          </option>
        ))}
      </select>
    </label>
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
  useRefreshOnSave(state);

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
    <form action={formAction} className="space-y-4">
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

      <div className="space-y-2">
        <InlinePolicySelect
          name="task_create_policy"
          label="Who can add tasks"
          value={createPolicy}
          onChange={setCreatePolicy}
          labels={CREATE_POLICY_LABELS}
          options={["everyone", "adults", "admins"]}
        />
        <InlinePolicySelect
          name="task_edit_policy"
          label="Who can edit tasks"
          value={editPolicy}
          onChange={setEditPolicy}
          labels={EDIT_POLICY_LABELS}
          options={["everyone", "creator", "admins"]}
        />
        <InlinePolicySelect
          name="task_complete_policy"
          label="Who can complete tasks"
          value={completePolicy}
          onChange={setCompletePolicy}
          labels={COMPLETE_POLICY_LABELS}
          options={["assignees", "everyone", "admins"]}
        />
      </div>

      <SaveFeedback state={state} />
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
}: {
  household: Household;
  canManage: boolean;
  hasKids: boolean;
  feedReady: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    saveDisplayPreferencesAction,
    null,
  );
  useRefreshOnSave(state);

  if (!feedReady) {
    return (
      <div className="rounded-2xl border border-line bg-wash px-4 py-3.5">
        <p className="text-[11.5px] font-semibold text-deep">
          Display settings need one more database step.
        </p>
        <p className="mt-1 text-[10.5px] leading-4 text-muted">
          The kids’ corner switch is stored in the feed migration, which has not
          been applied to this project yet. Everything else keeps working in the
          meantime.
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
    <form action={formAction} className="space-y-3">
      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-wash/60 px-3 py-2">
        <span className="text-[11.5px] font-semibold text-deep">
          Fairness &amp; points
        </span>
        <span className="relative inline-flex shrink-0 items-center">
          <input
            type="checkbox"
            name="fairness_enabled"
            value="true"
            defaultChecked={household.fairness_enabled ?? true}
            className="peer sr-only"
            aria-label="Show fairness and points"
          />
          <span className="relative block h-6 w-11 rounded-full bg-seaglass/70 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-teal peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-paper peer-checked:bg-teal after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow-sm after:transition-all after:content-[''] peer-checked:after:left-[22px]" />
        </span>
      </label>

      {hasKids ? (
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-wash/60 px-3 py-2">
          <span className="text-[11.5px] font-semibold text-deep">
            Kids’ corner
          </span>
          <span className="relative inline-flex shrink-0 items-center">
            <input
              type="checkbox"
              name="show_kids_corner"
              value="true"
              defaultChecked={household.show_kids_corner ?? true}
              className="peer sr-only"
              aria-label="Show kids’ corner"
            />
            <span className="relative block h-6 w-11 rounded-full bg-seaglass/70 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-teal peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-paper peer-checked:bg-teal after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow-sm after:transition-all after:content-[''] peer-checked:after:left-[22px]" />
          </span>
        </label>
      ) : (
        <input
          type="hidden"
          name="show_kids_corner"
          value={household.show_kids_corner ? "true" : "false"}
        />
      )}

      <SaveFeedback state={state} />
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
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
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
          className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg bg-paper px-3 text-[11.5px] font-semibold text-deep shadow-sm transition-colors hover:bg-seaglass/40 sm:h-9"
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
  useRefreshOnSave(state);
  useRefreshOnSave(removeState);

  const canEditRole = isAdmin(viewer) && !isYou;
  const canRemove = isAdmin(viewer) && !isYou;
  const roleMeta = ROLE_META[member.role] ?? ROLE_META.adult;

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
            <Badge className={roleMeta.badge}>
              {member.role === "admin" && <Shield className="h-3 w-3" />}
              {roleMeta.label}
            </Badge>
            {member.user_id === null && (
              <span className="rounded-full bg-mist px-2 py-0.5 text-[10.5px] font-medium text-muted">
                no login
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[10.5px] text-muted">
            {roleMeta.description}
          </p>
        </div>
      </div>

      {(canEditRole || canRemove) && (
        <div className="mt-3 flex flex-col gap-2 border-t border-line/70 pt-3 sm:flex-row sm:items-center">
          {canEditRole && (
            <form
              action={formAction}
              onSubmit={(event) => {
                const nextRole = String(
                  new FormData(event.currentTarget).get("role") ?? member.role,
                );
                if (nextRole === member.role) return;
                const nextLabel =
                  ROLE_META[nextRole as keyof typeof ROLE_META]?.label ??
                  nextRole;
                if (
                  !window.confirm(
                    `Change ${member.display_name}’s role from ${roleMeta.label} to ${nextLabel}?`,
                  )
                ) {
                  event.preventDefault();
                }
              }}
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
                <option value="admin">Admin</option>
                <option value="adult">Adult</option>
                <option value="child">Child</option>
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
          <SaveFeedback state={state} />
          <SaveFeedback state={removeState} />
        </div>
      )}
    </div>
  );
}

function AddChildForm() {
  const [state, formAction, pending] = useActionState(addChildAction, null);
  const [emoji, setEmoji] = useState(KID_EMOJIS[0]);
  const [color, setColor] = useState("#C49552");
  useRefreshOnSave(state);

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
      <SaveFeedback state={state} />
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
        This removes every area, task, feed post and other member from{" "}
        <strong className="font-semibold text-deep">{household.name}</strong>. It
        also resets the rules, time budget and feed preferences. Your login and
        profile stays, and you will go straight to area setup.
      </p>

      <form
        action={formAction}
        onSubmit={(event) => {
          if (
            !window.confirm(
              `Reset ${household.name}? This removes its areas, tasks, feed posts and other members. This cannot be undone.`,
            )
          ) {
            event.preventDefault();
          }
        }}
        className="mt-4 space-y-3"
      >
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
        <SaveFeedback state={state} />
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
          This cannot be undone. Completed tasks and points history go with it.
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
  useRefreshOnSave(state);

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
        <p className="text-[10.5px] leading-4 text-muted">
          Houseful also calculates a suggested split automatically from assigned responsibility points in Insights.
        </p>
        {adults.map((adult) => (
          <div key={adult.id} className="flex items-center justify-between gap-3 rounded-xl bg-wash px-3.5 py-2.5 text-[12px]">
            <span className="inline-flex items-center gap-1.5 text-deep">
              <AppEmoji
                emoji={adult.emoji}
                fallback={adult.display_name.trim().charAt(0).toUpperCase()}
              />
              {adult.display_name}
            </span>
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
      <p className="rounded-xl bg-wash px-3 py-2 text-[10.5px] leading-4 text-muted">
        Insights also shows an automatic split calculated from assigned responsibility points.
      </p>
      {adults.map((adult) => (
        <div key={adult.id} className="flex items-center gap-3">
          <input type="hidden" name="memberId" value={adult.id} />
          <label className="min-w-0 flex-1 text-[12px] font-medium text-deep" htmlFor={`share-${adult.id}`}>
            <span className="inline-flex items-center gap-1.5">
              <AppEmoji
                emoji={adult.emoji}
                fallback={adult.display_name.trim().charAt(0).toUpperCase()}
              />
              {adult.display_name}
            </span>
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
      <SaveFeedback state={state} />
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

const SUMMARY_COUNTS = Array.from({ length: 12 }, (_, index) => index + 1);

function FeedSharingCard({
  member,
  household,
  canManage,
}: {
  member: HouseholdMember;
  household: Household;
  canManage: boolean;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    saveFeedPreferencesAction,
    null,
  );
  const [summaryEnabled, setSummaryEnabled] = useState(
    household.feed_autopost === "daily",
  );
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [summaryPending, startSummaryTransition] = useTransition();
  const initialMode: MemberFeedShareMode =
    member.feed_share_mode === "summary"
      ? "summary"
      : member.feed_share_mode === "off"
        ? "off"
        : "items";
  const [mode, setMode] = useState<MemberFeedShareMode>(initialMode);
  const lastAutoMode = useRef<MemberFeedShareMode>(
    initialMode === "off" ? "items" : initialMode,
  );
  const [count, setCount] = useState(() => {
    const value = member.feed_summary_count ?? 1;
    return Number.isFinite(value) && value >= 1 && value <= 24
      ? Math.round(value)
      : 1;
  });
  const [period, setPeriod] = useState<MemberFeedSummaryPeriod>(
    member.feed_summary_period === "day" ? "day" : "week",
  );
  useRefreshOnSave(state);

  const autoShare = mode !== "off";
  const chooseMode = (next: "items" | "summary") => {
    lastAutoMode.current = next;
    setMode(next);
  };
  const toggleAutoShare = () => {
    if (mode === "off") {
      setMode(lastAutoMode.current === "summary" ? "summary" : "items");
    } else {
      lastAutoMode.current = mode;
      setMode("off");
    }
  };

  const toggleHouseholdSummary = () => {
    if (!canManage || summaryPending) return;
    const next = !summaryEnabled;
    setSummaryError(null);
    setSummaryEnabled(next);
    startSummaryTransition(async () => {
      const result = await setHouseholdSummaryEnabledAction(next);
      if (result?.error) {
        setSummaryEnabled(!next);
        setSummaryError(result.error);
        return;
      }
      router.refresh();
    });
  };

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-mist text-teal">
          <Rss className="h-4 w-4" />
        </span>
        <div>
          <h2 className="font-display text-xl font-medium tracking-[-0.02em] text-deep">
            Your feed sharing
          </h2>
          <p className="text-[10.5px] text-muted">
            Choose whether finished tasks appear on the household feed.
          </p>
        </div>
      </div>

      {member.feed_share_mode === undefined && (
        <p className="mb-3 rounded-xl border border-dashed border-seaglass bg-wash/70 px-3.5 py-2.5 text-[11px] leading-5 text-muted">
          Saving per-person feed sharing needs the latest database update. Run
          the newest Supabase migration to switch it on.
        </p>
      )}

      <form action={formAction} className="space-y-3">
        <input type="hidden" name="feed_share_mode" value={mode} />
        <div className="flex items-start justify-between gap-3 rounded-2xl border border-line bg-wash/60 px-3.5 py-3">
          <div className="min-w-0">
            <p className="text-[12.5px] font-semibold text-deep">
              Auto-share finished tasks
            </p>
            <p className="mt-0.5 text-[11px] leading-5 text-muted">
              {autoShare
                ? "Finished tasks appear on the household feed automatically."
                : "Off. Nothing posts unless you tap Share on a finished task."}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoShare}
            aria-label={
              autoShare
                ? "Turn off automatic feed sharing"
                : "Turn on automatic feed sharing"
            }
            onClick={toggleAutoShare}
            className="inline-flex min-h-11 min-w-16 shrink-0 items-center justify-center rounded-full px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
          >
            <span
              className={cn(
                "relative block h-7 w-12 rounded-full transition-colors",
                autoShare ? "bg-teal" : "bg-seaglass/70",
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 h-6 w-6 rounded-full bg-white shadow-sm transition-all",
                  autoShare ? "left-[22px]" : "left-0.5",
                )}
              />
            </span>
          </button>
        </div>

        {autoShare && (
          <div className="space-y-2">
            <label
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition-colors",
                mode === "items"
                  ? "border-teal bg-wash/70"
                  : "border-line bg-paper hover:border-seaglass",
              )}
            >
              <input
                type="radio"
                name="feed_share_style"
                value="items"
                checked={mode === "items"}
                onChange={() => chooseMode("items")}
                className="mt-0.5 h-4 w-4 accent-teal"
              />
              <span className="min-w-0">
                <span className="block text-[12.5px] font-semibold text-deep">
                  Share each finished task
                </span>
                <span className="mt-0.5 block text-[11px] leading-5 text-muted">
                  Every task credited to you posts to the feed as it happens.
                </span>
              </span>
            </label>

            <label
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition-colors",
                mode === "summary"
                  ? "border-teal bg-wash/70"
                  : "border-line bg-paper hover:border-seaglass",
              )}
            >
              <input
                type="radio"
                name="feed_share_style"
                value="summary"
                checked={mode === "summary"}
                onChange={() => chooseMode("summary")}
                className="mt-0.5 h-4 w-4 accent-teal"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-[12.5px] font-semibold text-deep">
                  Post a summary of my tasks
                </span>
                <span className="mt-0.5 block text-[11px] leading-5 text-muted">
                  One combined post of the tasks you finished, on your schedule.
                </span>
                {mode === "summary" && (
                  <span className="mt-3 flex flex-wrap items-center gap-2">
                    <select
                      name="feed_summary_count"
                      value={count}
                      onChange={(event) => setCount(Number(event.target.value))}
                      className={cn(selectClass, "h-9 w-20 text-[12px]")}
                      aria-label="Summary frequency"
                    >
                      {SUMMARY_COUNTS.map((value) => (
                        <option key={value} value={value}>
                          {value}
                        </option>
                      ))}
                    </select>
                    <span className="text-[11.5px] text-muted">
                      {count === 1 ? "time" : "times"} per
                    </span>
                    <select
                      name="feed_summary_period"
                      value={period}
                      onChange={(event) =>
                        setPeriod(event.target.value === "day" ? "day" : "week")
                      }
                      className={cn(selectClass, "h-9 w-24 text-[12px]")}
                      aria-label="Summary period"
                    >
                      <option value="day">day</option>
                      <option value="week">week</option>
                    </select>
                  </span>
                )}
              </span>
            </label>
          </div>
        )}

        {mode !== "summary" && (
          <>
            <input type="hidden" name="feed_summary_count" value={count} />
            <input type="hidden" name="feed_summary_period" value={period} />
          </>
        )}

        <SaveFeedback state={state} />
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Check className="h-4 w-4" />
          )}
          Save feed sharing
        </Button>
      </form>

      <div className="mt-5 border-t border-line pt-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[12.5px] font-semibold text-deep">
              Houseful daily summary
            </p>
            <p className="mt-0.5 text-[11px] leading-5 text-muted">
              One combined recap of what the whole house finished, posted by
              Houseful. It can run alongside the personal sharing above.
              Turning it on catches up on the next feed visit; after that it
              refreshes daily.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={summaryEnabled}
            aria-label={
              summaryEnabled
                ? "Turn off the Houseful daily summary"
                : "Turn on the Houseful daily summary"
            }
            disabled={!canManage || summaryPending}
            onClick={toggleHouseholdSummary}
            className="inline-flex min-h-11 min-w-16 shrink-0 items-center justify-center rounded-full px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span
              className={cn(
                "relative flex h-7 w-12 items-center rounded-full transition-colors",
                summaryEnabled ? "bg-teal" : "bg-seaglass/70",
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-sm transition-all",
                  summaryEnabled ? "left-[22px]" : "left-0.5",
                )}
              >
                {summaryPending && (
                  <Loader2 className="h-3 w-3 animate-spin text-deep" />
                )}
              </span>
            </span>
          </button>
        </div>
        <p className="mt-2 text-[10.5px] leading-4 text-muted">
          {summaryEnabled
            ? "On — Houseful posts a daily whole-house recap."
            : "Off — only the personal sharing choices above are used."}
        </p>
        {!canManage && (
          <p className="mt-1 text-[10.5px] leading-4 text-muted">
            Only household admins can change the Houseful summary.
          </p>
        )}
        {summaryError && (
          <p role="alert" className="mt-2 text-[11px] text-clay">
            {summaryError}
          </p>
        )}
      </div>
    </Card>
  );
}

function ReduceEmojiToggle({
  enabled,
  section,
}: {
  enabled: boolean;
  section: string;
}) {
  const nextValue = enabled ? "off" : "on";
  return (
    <div className="mt-4 flex items-start justify-between gap-3 border-t border-line pt-4">
      <div className="min-w-0">
        <p className="text-[12px] font-semibold text-deep">Reduce emojis</p>
        <p className="mt-0.5 text-[10.5px] leading-4 text-muted">
          Hide decorative emojis and show initials for people. Area names and
          task labels stay readable.
        </p>
      </div>
      <form
        action="/app/reduced-emoji"
        method="post"
        className="flex shrink-0 items-center gap-2"
      >
        <input type="hidden" name="enabled" value={nextValue} />
        <input type="hidden" name="section" value={section} />
        <span
          className={cn(
            "text-[10.5px] font-semibold uppercase tracking-[0.08em]",
            enabled ? "text-teal" : "text-muted",
          )}
          aria-hidden="true"
        >
          {enabled ? "On" : "Off"}
        </span>
        <button
          type="submit"
          role="switch"
          aria-checked={enabled}
          aria-label={
            enabled ? "Turn off reduced emojis" : "Turn on reduced emojis"
          }
          className="inline-flex min-h-11 min-w-16 shrink-0 items-center justify-center rounded-full px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
        >
          <span
            className={cn(
              "relative block h-7 w-12 rounded-full transition-colors",
              enabled ? "bg-teal" : "bg-seaglass/70",
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 h-6 w-6 rounded-full bg-white shadow-sm transition-all",
                enabled ? "left-[22px]" : "left-0.5",
              )}
            />
          </span>
        </button>
      </form>
    </div>
  );
}

function SharedDeviceCard({
  enabled: initialEnabled,
  section,
}: {
  enabled: boolean;
  section: string;
}) {
  // The hook reads the cookie first and falls back to localStorage on this
  // browser, so the switch stays truthful even if cookies are unavailable.
  const { enabled } = useSharedDeviceMode(initialEnabled);
  const nextValue = enabled ? "off" : "on";
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-mist text-teal">
            <Users className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-display text-xl font-medium tracking-[-0.02em] text-deep">
              Shared device
            </h2>
            <p className="text-[10.5px] text-muted">
              For a tablet or iPad more than one person uses.
            </p>
          </div>
        </div>
        <form
          action="/app/settings/shared-device"
          method="post"
          onSubmit={() => {
            // Save the device-local fallback before the native POST sets the
            // cookie and reloads, so the toggle still works if cookies are blocked.
            writeSharedDevicePreference(nextValue === "on");
          }}
          className="flex shrink-0 items-center gap-2"
        >
          <input type="hidden" name="enabled" value={nextValue} />
          <input type="hidden" name="section" value={section} />
          <span
            className={cn(
              "text-[10.5px] font-semibold uppercase tracking-[0.08em]",
              enabled ? "text-teal" : "text-muted",
            )}
            aria-hidden="true"
          >
            {enabled ? "On" : "Off"}
          </span>
          <button
            type="submit"
            role="switch"
            aria-checked={enabled}
            className="inline-flex min-h-11 min-w-16 shrink-0 items-center justify-center rounded-full px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
            aria-label={
              enabled
                ? "Turn off shared device mode"
                : "Turn on shared device mode"
            }
          >
            <span
              className={cn(
                "relative block h-7 w-12 rounded-full transition-colors",
                enabled ? "bg-teal" : "bg-seaglass/70",
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 h-6 w-6 rounded-full bg-white shadow-sm transition-all",
                  enabled ? "left-[22px]" : "left-0.5",
                )}
              />
            </span>
          </button>
        </form>
      </div>
      <p className="mt-3 text-[11.5px] leading-5 text-muted">
        When on, checking off a task on this device asks who actually completed
        it and gives them the credit. This setting is saved on this device only.
      </p>
    </Card>
  );
}

function DeviceAccountCard({ member }: { member: HouseholdMember }) {
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-mist text-teal">
            <LogOut className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-display text-xl font-medium tracking-[-0.02em] text-deep">
              Account on this device
            </h2>
            <p className="text-[10.5px] text-muted">
              Signed in as {member.display_name}. Sign out to use another login
              on this device.
            </p>
          </div>
        </div>
        <form action="/auth/logout" method="post">
          <Button type="submit" variant="secondary" size="sm">
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </Button>
        </form>
      </div>
    </Card>
  );
}

const SETTINGS_SECTIONS = [
  { id: "you", label: "You & people" },
  { id: "household", label: "Household" },
  { id: "fairness", label: "Fairness & data" },
] as const;

export function SettingsView({
  household,
  member,
  members,
  origin,
  feedReady,
  vacations = [],
  vacationsReady = false,
  fairnessReady = false,
  initialSharedDevice = false,
  initialTheme = "system",
  initialReduceEmoji = false,
  section = "you",
}: {
  household: Household;
  member: HouseholdMember;
  members: HouseholdMember[];
  origin: string;
  feedReady: boolean;
  vacations?: HouseholdVacation[];
  vacationsReady?: boolean;
  fairnessReady?: boolean;
  initialSharedDevice?: boolean;
  initialTheme?: ThemeChoice;
  initialReduceEmoji?: boolean;
  section?: (typeof SETTINGS_SECTIONS)[number]["id"];
}) {
  const admin = isAdmin(member);
  const kids = members.filter((person) => person.role === "child");
  const adults = members.filter((person) => person.role !== "child");

  return (
    <div className="space-y-4">
      <nav
        className="inline-flex flex-wrap rounded-xl border border-line bg-paper p-0.5"
        aria-label="Settings sections"
      >
        {SETTINGS_SECTIONS.map((tab) => (
          <Link
            key={tab.id}
            href={`/app/settings?section=${tab.id}`}
            aria-current={section === tab.id ? "true" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center rounded-[10px] px-3.5 text-[12px] font-semibold transition-colors sm:min-h-9",
              section === tab.id
                ? "bg-deep text-white shadow-sm"
                : "text-muted hover:text-deep",
            )}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {section === "you" && (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <div className="min-w-0 space-y-5">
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

          <div className="min-w-0 space-y-5">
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
              <ThemeControl initialChoice={initialTheme} />
              <ReduceEmojiToggle
                enabled={initialReduceEmoji}
                section={section}
              />
            </Card>

            <FeedSharingCard
              member={member}
              household={household}
              canManage={admin}
            />
            <SharedDeviceCard
              enabled={initialSharedDevice}
              section={section}
            />
            <DeviceAccountCard member={member} />
          </div>
        </div>
      )}

      {section === "household" && (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <div className="min-w-0 space-y-5">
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
                    Household display
                  </h2>
                  <p className="text-[10.5px] text-muted">
                    Fairness, points, and what shows around the app.
                  </p>
                </div>
              </div>
              <DisplayPreferences
                household={household}
                canManage={admin}
                hasKids={hasChildMember(members)}
                feedReady={feedReady}
              />
            </Card>
          </div>

          <div className="min-w-0 space-y-5">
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

            {admin && (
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
                      Add areas and layer in more tasks.
                    </p>
                  </div>
                </div>
                <p className="text-[11.5px] leading-5 text-muted">
                  The setup wizard stays available after onboarding. Use it to map
                  new areas, rename areas, and pull in the next wave of suggested
                  tasks.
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
            )}
          </div>
        </div>
      )}

      {section === "fairness" && (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <div className="min-w-0 space-y-5">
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
                    What feels fair for your household, in your own words (and
                    numbers).
                  </p>
                </div>
              </div>
              <AgreedSplitCard
                members={members}
                canManage={admin}
                fairnessReady={fairnessReady}
              />
            </Card>
          </div>

          <div className="min-w-0 space-y-5">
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
              <div className="[&_p]:text-white [&_.font-mono]:text-white [&_.rounded-xl]:border-white/10 [&_.rounded-xl]:bg-black/20 [&_button]:bg-white [&_button]:text-[#223a3e] [&_button:hover]:bg-[#eaf0f0]">
                <InviteCard household={household} origin={origin} />
              </div>
            </Card>

            {isAdmin(member) && <DangerZone household={household} />}
          </div>
        </div>
      )}
    </div>
  );
}
