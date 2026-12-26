"use client";

import { Modal } from "@/components/modal";
import { Avatar, Button } from "@/components/ui";
import type { HouseholdMember } from "@/lib/types";

export function CompletionPicker({
  open,
  taskTitle,
  dateLabel,
  members,
  onSelect,
  onClose,
}: {
  open: boolean;
  taskTitle: string;
  dateLabel?: string | null;
  members: HouseholdMember[];
  onSelect: (member: HouseholdMember) => void;
  onClose: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Who completed this task?"
      description={
        dateLabel ? `${taskTitle} · ${dateLabel}` : taskTitle
      }
      size="sm"
    >
      <div className="space-y-3">
        <p className="text-[11.5px] leading-5 text-muted">
          Shared device mode is on for this device. Choose who actually did this
          task so they get the credit.
        </p>
        <div className="space-y-2">
          {members.map((member) => (
            <button
              key={member.id}
              type="button"
              onClick={() => onSelect(member)}
              className="flex w-full min-h-12 items-center gap-3 rounded-2xl border border-line bg-paper px-3.5 py-2.5 text-left transition-colors hover:border-seaglass hover:bg-wash"
            >
              <Avatar member={member} size="md" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold text-deep">
                  {member.display_name}
                </span>
                <span className="block text-[10.5px] capitalize text-muted">
                  {member.role}
                </span>
              </span>
            </button>
          ))}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="w-full"
          onClick={onClose}
        >
          Cancel
        </Button>
      </div>
    </Modal>
  );
}
