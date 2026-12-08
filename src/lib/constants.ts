import type {
  CompletePolicy,
  CreatePolicy,
  EditPolicy,
  HeatTone,
  HouseholdRole,
  TaskCategory,
  TaskPriority,
  TaskStatus,
} from "@/lib/types";

export const CATEGORY_META: Record<
  TaskCategory,
  { label: string; emoji: string; tint: string; text: string }
> = {
  cleaning: {
    label: "Cleaning",
    emoji: "🧽",
    tint: "bg-[#e7f0ef]",
    text: "text-[#3f6668]",
  },
  kitchen: {
    label: "Kitchen",
    emoji: "🍋",
    tint: "bg-[#f4efe4]",
    text: "text-[#7c6744]",
  },
  laundry: {
    label: "Laundry",
    emoji: "🧺",
    tint: "bg-[#e9eef4]",
    text: "text-[#556b7d]",
  },
  maintenance: {
    label: "Maintenance",
    emoji: "🔧",
    tint: "bg-[#f1ece8]",
    text: "text-[#7b6255]",
  },
  organizing: {
    label: "Organising",
    emoji: "🗂️",
    tint: "bg-[#eef0e6]",
    text: "text-[#69704d]",
  },
  pets: {
    label: "Pets",
    emoji: "🐾",
    tint: "bg-[#f3ece7]",
    text: "text-[#826556]",
  },
  garden: {
    label: "Garden",
    emoji: "🌿",
    tint: "bg-[#e6f0e8]",
    text: "text-[#4e7056]",
  },
  other: {
    label: "Other",
    emoji: "✨",
    tint: "bg-[#edf1f1]",
    text: "text-[#607879]",
  },
};

export const CATEGORY_ORDER: TaskCategory[] = [
  "cleaning",
  "kitchen",
  "laundry",
  "maintenance",
  "organizing",
  "pets",
  "garden",
  "other",
];

export const STATUS_META: Record<
  TaskStatus,
  { label: string; dot: string; badge: string }
> = {
  todo: {
    label: "To do",
    dot: "bg-[#9bb5b5]",
    badge: "bg-[#edf3f2] text-[#527476]",
  },
  in_progress: {
    label: "In progress",
    dot: "bg-[#d3a35d]",
    badge: "bg-[#f7f0e3] text-[#7c6744]",
  },
  done: {
    label: "Done",
    dot: "bg-[#628b8d]",
    badge: "bg-[#e6efee] text-[#3f6668]",
  },
};

export const PRIORITY_META: Record<
  TaskPriority,
  { label: string; badge: string; dot: string }
> = {
  low: {
    label: "Light",
    badge: "bg-[#f0f4f3] text-[#6d8587]",
    dot: "bg-[#b9d0d0]",
  },
  medium: {
    label: "Steady",
    badge: "bg-[#f4f1e8] text-[#7c6744]",
    dot: "bg-[#d3a35d]",
  },
  high: {
    label: "Priority",
    badge: "bg-[#f5eae6] text-[#9a5844]",
    dot: "bg-[#b86b55]",
  },
};

export const HEAT_META: Record<
  HeatTone,
  { label: string; badge: string; bar: string; text: string; ring: string }
> = {
  cool: {
    label: "Cool",
    badge: "bg-[#e7f0ef] text-[#3f6668]",
    bar: "bg-[#628B8D]",
    text: "text-[#3f6668]",
    ring: "border-[#b9d0d0]",
  },
  warming: {
    label: "Warming",
    badge: "bg-[#f4f1e8] text-[#7c6744]",
    bar: "bg-[#c9a25e]",
    text: "text-[#7c6744]",
    ring: "border-[#e4d3ae]",
  },
  warm: {
    label: "Warm",
    badge: "bg-[#f6eee2] text-[#8a6138]",
    bar: "bg-[#d1924f]",
    text: "text-[#8a6138]",
    ring: "border-[#e7c9a3]",
  },
  hot: {
    label: "Hot",
    badge: "bg-[#f5eae6] text-[#9a5844]",
    bar: "bg-[#b86b55]",
    text: "text-[#9a5844]",
    ring: "border-[#e2bfb2]",
  },
  critical: {
    label: "Critical",
    badge: "bg-[#f4e3df] text-[#8f3f2f]",
    bar: "bg-[#9e4a3a]",
    text: "text-[#8f3f2f]",
    ring: "border-[#d9b0a6]",
  },
};

export const FREQUENCY_PRESETS = [
  { label: "Daily", interval: 1, unit: "day" as const },
  { label: "Every 2 days", interval: 2, unit: "day" as const },
  { label: "Weekly", interval: 1, unit: "week" as const },
  { label: "Fortnightly", interval: 2, unit: "week" as const },
  { label: "Monthly", interval: 1, unit: "month" as const },
  { label: "Quarterly", interval: 3, unit: "month" as const },
  { label: "Annually", interval: 1, unit: "year" as const },
];

export const DURATION_OPTIONS = [5, 10, 15, 20, 30, 45, 60, 90, 120];

export const SHORTLIST_TIME_OPTIONS = [10, 15, 30, 45, 60, 90, 120];

export const ROLE_META: Record<
  HouseholdRole,
  { label: string; description: string; badge: string }
> = {
  owner: {
    label: "Owner",
    description: "Full access, including household settings.",
    badge: "bg-deep text-white",
  },
  admin: {
    label: "Admin",
    description: "Can manage people, chores and household rules.",
    badge: "bg-[#dce9e8] text-deep",
  },
  adult: {
    label: "Adult",
    description: "Can take part in the shared household.",
    badge: "bg-mist text-deep",
  },
  child: {
    label: "Child",
    description: "Gets the playful chore view and star points.",
    badge: "bg-[#f4ecdc] text-[#7c6744]",
  },
};

export const CREATE_POLICY_LABELS: Record<CreatePolicy, string> = {
  everyone: "Everyone in the house",
  adults: "Adults and admins",
  admins: "Admins only",
};

export const EDIT_POLICY_LABELS: Record<EditPolicy, string> = {
  everyone: "Everyone in the house",
  creator: "The person who added it",
  admins: "Admins only",
};

export const COMPLETE_POLICY_LABELS: Record<CompletePolicy, string> = {
  everyone: "Anyone in the house",
  assignees: "People assigned to the task",
  admins: "Admins only",
};

export const MEMBER_COLORS = [
  { name: "Blue teal", value: "#628B8D" },
  { name: "Deep teal", value: "#304B50" },
  { name: "Sea glass", value: "#8FB2B1" },
  { name: "Clay", value: "#B86B55" },
  { name: "Gold", value: "#C49552" },
  { name: "Sage", value: "#7E9277" },
];

export const MEMBER_EMOJIS = [
  "🌿",
  "🌞",
  "🌊",
  "🍋",
  "🐚",
  "🪴",
  "🐾",
  "☕",
  "🧺",
  "✨",
];

export const POINT_OPTIONS = [5, 10, 15, 20, 30, 45, 60];

export const INVITE_CODE_LENGTH = 6;
