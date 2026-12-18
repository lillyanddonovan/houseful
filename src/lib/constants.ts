import type {
  CompletePolicy,
  CreatePolicy,
  EditPolicy,
  FeedAutopost,
  FeedFrequency,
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
    label: "Food & meals",
    emoji: "🍳",
    tint: "bg-[#f4efe4]",
    text: "text-[#7c6744]",
  },
  laundry: {
    label: "Washing & linens",
    emoji: "🧺",
    tint: "bg-[#e9eef4]",
    text: "text-[#556b7d]",
  },
  maintenance: {
    label: "Repairs",
    emoji: "🔧",
    tint: "bg-[#f1ece8]",
    text: "text-[#7b6255]",
  },
  organizing: {
    label: "Organizing",
    emoji: "🗂️",
    tint: "bg-[#eef0e6]",
    text: "text-[#69704d]",
  },
  pets: {
    label: "Pet care",
    emoji: "🐾",
    tint: "bg-[#f3ece7]",
    text: "text-[#826556]",
  },
  garden: {
    label: "Plants & outdoors",
    emoji: "🌿",
    tint: "bg-[#e6f0e8]",
    text: "text-[#4e7056]",
  },
  other: {
    label: "Other",
    emoji: "✨",
    tint: "bg-[#edf1f1]",
    text: "text-[#526a6c]",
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
    badge: "bg-[#f0f4f3] text-[#566d6f]",
    dot: "bg-[#b9d0d0]",
  },
  medium: {
    label: "Steady",
    badge: "bg-[#f4f1e8] text-[#7c6744]",
    dot: "bg-[#d3a35d]",
  },
  high: {
    label: "Priority",
    badge: "bg-[#f5eae6] text-[#8e4a37]",
    dot: "bg-[#b86b55]",
  },
};

export const FEED_FREQUENCY_LABELS: Record<FeedFrequency, string> = {
  daily: "Daily",
  weekly: "Weekly",
  off: "Off",
};

export const FEED_AUTOPOST_LABELS: Record<FeedAutopost, string> = {
  instant: "As each job is finished",
  daily: "One daily update",
  off: "Only when someone taps Share",
};

export const FEED_AUTOPOST_HOURS = [
  6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22,
];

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

/** Animals, weather and space — clearer and more playful for a child profile. */
export const KID_EMOJIS = [
  "🦊",
  "🐼",
  "🐨",
  "🐸",
  "🦄",
  "🐙",
  "🦋",
  "🐝",
  "🦖",
  "🌟",
  "🌈",
  "🚀",
];

/**
 * The grown-up category emoji set leans on small stationery and food symbols
 * (a lemon for the kitchen, a filing tray for organising). Children get the
 * same categories with toys and animals instead.
 */
export const KID_CATEGORY_EMOJI: Record<TaskCategory, string> = {
  cleaning: "🫧",
  kitchen: "🥞",
  laundry: "🧦",
  maintenance: "🛠️",
  organizing: "🧸",
  pets: "🐶",
  garden: "🌻",
  other: "⭐",
};

export const POINT_OPTIONS = [5, 10, 15, 20, 30, 45, 60];

/** Starter prizes for the kids' star jar. Adults can also write their own. */
export const REWARD_PRESETS = [
  { title: "Get ice cream", emoji: "🍦", stars: 30 },
  { title: "Watch a movie together", emoji: "🎬", stars: 45 },
  { title: "Pizza party", emoji: "🍕", stars: 60 },
  { title: "Pick the weekend outing", emoji: "🎡", stars: 75 },
] as const;

export const REWARD_EMOJIS = [
  "🎁",
  "🍦",
  "🍕",
  "🎬",
  "🎡",
  "🧁",
  "🎨",
  "🦄",
] as const;

export const INVITE_CODE_LENGTH = 6;
