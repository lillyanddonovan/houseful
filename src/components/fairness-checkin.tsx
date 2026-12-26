"use client";

import { useActionState, useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { submitPerceivedSplitAction } from "@/app/actions/fairness";
import { Button, Card, inputClass } from "@/components/ui";
import type { ActionState, FairnessCheckin, HouseholdMember } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AppEmoji } from "@/components/app-emoji";

function InlineMessage({ state }: { state: ActionState }) {
  if (!state?.error && !state?.success) return null;
  return (
    <p className={cn("rounded-xl px-3.5 py-2.5 text-[11.5px]", state.error ? "bg-[#f7eae5] text-[#98543f]" : "bg-[#e7f0ef] text-[#3f6668]")} role="status">
      {state.error ?? state.success}
    </p>
  );
}

export function FairnessCheckinCard({
  adults,
  currentMemberId,
  checkins,
  revealed,
  compact = false,
}: {
  adults: HouseholdMember[];
  currentMemberId: string;
  checkins: FairnessCheckin[];
  revealed: boolean;
  compact?: boolean;
}) {
  const mine = checkins.find((c) => c.member_id === currentMemberId);
  const router = useRouter();
  const [state, formAction, pending] = useActionState(submitPerceivedSplitAction, null);
  const [editing, setEditing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (state?.success) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- close the form after a successful save
      setEditing(false);
      router.refresh();
    }
  }, [state, router]);
  const [values, setValues] = useState<Record<string, string>>(() => {
    const next: Record<string, string> = {};
    for (const adult of adults) {
      const existing = mine?.perceived?.[adult.id];
      next[adult.id] = typeof existing === "number" ? String(existing) : "";
    }
    return next;
  });

  const total = adults.reduce((sum, a) => {
    const n = Number(values[a.id]);
    return sum + (Number.isFinite(n) && values[a.id] !== "" ? n : 0);
  }, 0);
  const submittedCount = new Set(checkins.map((c) => c.member_id)).size;
  const showForm = !mine || editing;

  const remaining = Math.max(0, adults.length - submittedCount);
  const statusText = !mine
    ? "Not checked in yet."
    : revealed
      ? "Everyone has checked in."
      : `Waiting for ${remaining} more ${remaining === 1 ? "person" : "people"} to check in.`;

  if (compact && !expanded) {
    return (
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-teal">
              Perception check-in
            </p>
            <p className="mt-0.5 font-display text-lg font-medium tracking-[-0.02em] text-deep">
              How does it feel right now?
            </p>
            <p className="mt-0.5 text-[11px] text-muted">{statusText}</p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              setExpanded(true);
              if (mine && !revealed) setEditing(true);
            }}
          >
            {!mine ? "Check in" : revealed ? "View views" : "Edit check-in"}
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card className={compact ? "p-4" : "p-5"}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-teal">
            Perception check-in
          </p>
          <h2
            className={cn(
              "mt-1 font-display font-medium tracking-[-0.03em] text-deep",
              compact ? "text-xl" : "text-2xl",
            )}
          >
            How does it feel right now?
          </h2>
        </div>
        {compact && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setExpanded(false);
              setEditing(false);
            }}
          >
            Close
          </Button>
        )}
      </div>
      <p className="mt-1 text-[12px] leading-5 text-muted">
        Privately share how you think household responsibilities are currently divided. Your answer stays private until every adult has checked in. There are no wrong answers.
      </p>

      {showForm ? (
        <form action={formAction} className="mt-4 space-y-3">
          {adults.map((adult) => (
            <div key={adult.id} className="flex items-center gap-3">
              <input type="hidden" name="memberId" value={adult.id} />
              <label className="min-w-0 flex-1 text-[12px] font-medium text-deep" htmlFor={`perceived-${adult.id}`}>
                {adult.id === currentMemberId ? (
                  "You"
                ) : (
                  <>
                    <AppEmoji
                      emoji={adult.emoji}
                      fallback={adult.display_name.trim().charAt(0).toUpperCase()}
                    />{" "}
                    {adult.display_name}
                  </>
                )}
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id={`perceived-${adult.id}`}
                  name={`perceived_${adult.id}`}
                  type="number"
                  min={0}
                  max={100}
                  inputMode="numeric"
                  value={values[adult.id] ?? ""}
                  onChange={(e) => setValues((prev) => ({ ...prev, [adult.id]: e.target.value }))}
                  placeholder="—"
                  className={cn(inputClass, "w-20 text-center text-[13px]")}
                  required
                />
                <span className="text-[12px] text-muted">%</span>
              </div>
            </div>
          ))}
          <div className="flex items-center justify-between rounded-xl bg-wash px-3.5 py-2 text-[11px]">
            <span className="text-muted">Total</span>
            <span className={cn("font-semibold", total !== 100 ? "text-[#98543f]" : "text-deep")}>{total}%</span>
          </div>
          <InlineMessage state={state} />
          <div className="flex items-center gap-2">
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Save my check-in
            </Button>
            {mine && (
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            )}
          </div>
        </form>
      ) : (
        <div className="mt-4 rounded-xl bg-wash px-3.5 py-3 text-[11px] leading-5 text-muted">
          <p className="font-medium text-deep">Your check-in is saved.</p>
          <p className="mt-1">
            {revealed
              ? "Everyone has checked in — you can compare views below."
              : `Waiting for ${remaining} more ${remaining === 1 ? "person" : "people"} to check in before answers are shown.`}
          </p>
          <button
            type="button"
            onClick={() => {
              const next: Record<string, string> = {};
              for (const adult of adults) {
                const existing = mine?.perceived?.[adult.id];
                next[adult.id] = typeof existing === "number" ? String(existing) : "";
              }
              setValues(next);
              setEditing(true);
            }}
            className="mt-1 inline-flex min-h-11 items-center text-[11.5px] font-semibold text-teal underline-offset-2 hover:underline sm:min-h-8"
          >
            Redo check-in
          </button>
        </div>
      )}

      {revealed && checkins.length > 0 && (
        <div className="mt-4 border-t border-line pt-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">How everyone saw it</p>
          <div className="mt-2 space-y-3">
            {adults.map((viewer) => {
              const checkin = checkins.find((c) => c.member_id === viewer.id);
              if (!checkin) return null;
              return (
                <div key={viewer.id} className="rounded-xl border border-line bg-paper px-3.5 py-3">
                  <p className="text-[11px] font-semibold text-deep">
                    {viewer.id === currentMemberId ? "You" : viewer.display_name} felt it was
                  </p>
                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                    {adults.map((subject) => (
                      <span key={subject.id} className="text-[10.5px] text-muted">
                        <span className="font-medium text-deep">{subject.id === viewer.id ? "You" : subject.display_name}</span>{" "}
                        {typeof checkin.perceived?.[subject.id] === "number" ? `${checkin.perceived[subject.id]}%` : "—"}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-[10.5px] leading-4 text-muted">
            Different views are normal. Use this as a calm starting point for a conversation, not a verdict.
          </p>
        </div>
      )}
    </Card>
  );
}
