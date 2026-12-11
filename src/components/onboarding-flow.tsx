"use client";

import { useActionState, useState } from "react";
import {
  ArrowRight,
  Check,
  Loader2,
  Plus,
  Users,
} from "lucide-react";
import {
  createHouseholdAction,
  joinHouseholdAction,
} from "@/app/actions/household";
import { Logo } from "@/components/logo";
import { MemberStylePicker } from "@/components/member-style-picker";
import { Button, Field, inputClass } from "@/components/ui";
import type { ActionState } from "@/lib/types";
import { cn } from "@/lib/utils";

type Mode = "create" | "join";

function Message({ state }: { state: ActionState }) {
  if (!state?.error) return null;
  return (
    <p
      role="alert"
      className="rounded-xl bg-[#f7eae5] px-3.5 py-2.5 text-[12px] leading-5 text-[#98543f]"
    >
      {state.error}
    </p>
  );
}

export function OnboardingFlow({
  defaultName,
  defaultInvite,
  initialMode,
}: {
  defaultName: string;
  defaultInvite: string;
  initialMode: Mode;
}) {
  const [mode, setMode] = useState<Mode>(
    defaultInvite ? "join" : initialMode,
  );
  const [createState, createAction, createPending] = useActionState(
    createHouseholdAction,
    null,
  );
  const [joinState, joinAction, joinPending] = useActionState(
    joinHouseholdAction,
    null,
  );

  const [createEmoji, setCreateEmoji] = useState("🌿");
  const [createColor, setCreateColor] = useState("#628B8D");
  const [joinEmoji, setJoinEmoji] = useState("🌞");
  const [joinColor, setJoinColor] = useState("#628B8D");

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_minmax(0,0.95fr)]">
      <aside className="relative hidden overflow-hidden bg-deep p-10 text-white lg:flex lg:flex-col xl:p-14">
        <div
          className="pointer-events-none absolute -right-20 top-10 h-72 w-72 rounded-full bg-seaglass/20 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 -left-16 h-80 w-80 rounded-full bg-teal/30 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative">
          <Logo href="/" inverted />
        </div>

        <div className="relative mt-auto max-w-md">
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-seaglass">
            One home, shared well
          </p>
          <h1 className="mt-3 font-display text-[clamp(2.4rem,3.4vw,3.4rem)] font-medium leading-[1.02] tracking-[-0.04em] text-balance">
            The work of a home, out in the open.
          </h1>
          <p className="mt-4 text-[13px] leading-6 text-white/65">
            Create a household or join the one you already belong to. Then
            everyone can see the work, take a fair share, and get credit for
            keeping the home running.
          </p>

          <div className="mt-8 space-y-3">
            {[
              "See what is actually on your plate",
              "Share tasks without losing ownership",
              "Points and fair-share insights, not guesswork",
            ].map((line) => (
              <div key={line} className="flex items-center gap-2.5 text-[12px]">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/10 text-seaglass">
                  <Check className="h-3 w-3" strokeWidth={3} />
                </span>
                <span className="text-white/75">{line}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative mt-10 flex items-center gap-3 rounded-2xl bg-white/5 p-3.5">
          <div className="flex -space-x-2">
            {["🌿", "🌞", "🌊", "🍋"].map((emoji) => (
              <span
                key={emoji}
                className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-deep bg-paper text-sm"
              >
                {emoji}
              </span>
            ))}
          </div>
          <p className="text-[11px] leading-4 text-white/60">
            Made for the people you live with.
          </p>
        </div>
      </aside>

      <main className="flex flex-col bg-canvas px-4 py-8 sm:px-8 lg:justify-center lg:px-12">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Logo href="/" />
          </div>

          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-teal">
            Set up your house
          </p>
          <h2 className="mt-2 font-display text-[2rem] font-medium leading-[1.05] tracking-[-0.03em] text-deep">
            {mode === "create"
              ? "Start a new household."
              : "Join your household."}
          </h2>
          <p className="mt-2 text-[12.5px] leading-6 text-muted">
            {mode === "create"
              ? "You will be the owner, with full control over rules and people."
              : "Enter the invite code someone from your home shared with you."}
          </p>

          <div className="mt-6 grid grid-cols-2 rounded-2xl border border-line bg-paper p-1">
            <button
              type="button"
              onClick={() => setMode("create")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-[12px] font-semibold transition-all",
                mode === "create"
                  ? "bg-deep text-white"
                  : "text-muted hover:text-deep",
              )}
            >
              <Plus className="h-3.5 w-3.5" />
              Create
            </button>
            <button
              type="button"
              onClick={() => setMode("join")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-[12px] font-semibold transition-all",
                mode === "join"
                  ? "bg-deep text-white"
                  : "text-muted hover:text-deep",
              )}
            >
              <Users className="h-3.5 w-3.5" />
              Join
            </button>
          </div>

          {mode === "create" ? (
            <form action={createAction} className="mt-6 space-y-4">
              <Field label="Household name" htmlFor="onboarding-house">
                <input
                  id="onboarding-house"
                  name="householdName"
                  required
                  maxLength={80}
                  placeholder="e.g. The Willow House"
                  className={inputClass}
                />
              </Field>
              <Field label="Your name" htmlFor="onboarding-name">
                <input
                  id="onboarding-name"
                  name="displayName"
                  required
                  maxLength={60}
                  defaultValue={defaultName}
                  className={inputClass}
                />
              </Field>
              <MemberStylePicker
                emoji={createEmoji}
                onEmojiChange={setCreateEmoji}
                color={createColor}
                onColorChange={setCreateColor}
              />
              <Message state={createState} />
              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={createPending}
              >
                {createPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ArrowRight className="h-4 w-4" />
                )}
                Create our household
              </Button>
            </form>
          ) : (
            <form action={joinAction} className="mt-6 space-y-4">
              <Field
                label="Invite code"
                htmlFor="onboarding-code"
                hint="6 characters"
              >
                <input
                  id="onboarding-code"
                  name="inviteCode"
                  required
                  maxLength={12}
                  defaultValue={defaultInvite}
                  placeholder="ABC123"
                  autoCapitalize="characters"
                  className={cn(
                    inputClass,
                    "font-mono text-base uppercase tracking-[0.18em]",
                  )}
                />
              </Field>
              <Field label="Your name" htmlFor="onboarding-join-name">
                <input
                  id="onboarding-join-name"
                  name="displayName"
                  required
                  maxLength={60}
                  defaultValue={defaultName}
                  className={inputClass}
                />
              </Field>
              <MemberStylePicker
                emoji={joinEmoji}
                onEmojiChange={setJoinEmoji}
                color={joinColor}
                onColorChange={setJoinColor}
              />
              <Message state={joinState} />
              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={joinPending}
              >
                {joinPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Users className="h-4 w-4" />
                )}
                Join the household
              </Button>
            </form>
          )}

          <p className="mt-6 text-center text-[11px] leading-5 text-muted">
            One household per person for now. You can always invite more people
            once you are in.
          </p>
        </div>
      </main>
    </div>
  );
}
