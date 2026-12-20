import type { User } from "@supabase/supabase-js";
import type {
  FeedPost,
  Household,
  HouseholdMember,
  Room,
  Task,
} from "@/lib/types";

const now = new Date();

function isoDaysAgo(days: number, hours = 9) {
  const date = new Date(now);
  date.setDate(date.getDate() - days);
  date.setHours(hours, 0, 0, 0);
  return date.toISOString();
}

function dateKey(offsetDays: number) {
  const date = new Date(now);
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export const DEMO_HOUSEHOLD: Household = {
  id: "demo-household",
  name: "The Willow House",
  owner_id: "demo-user-lil",
  invite_code: "WILLOW",
  task_create_policy: "everyone",
  task_edit_policy: "everyone",
  task_complete_policy: "assignees",
  setup_completed_at: isoDaysAgo(120, 10),
  last_reviewed_at: isoDaysAgo(12, 10),
  show_kids_corner: true,
  feed_frequency: "weekly",
  feed_last_summarised_at: isoDaysAgo(2, 8),
  feed_autopost: "instant",
  feed_autopost_hour: 18,
  feed_last_autopost_at: isoDaysAgo(1, 18),
  plan_minutes: 60,
  created_at: isoDaysAgo(120),
};

export const DEMO_ROOMS: Room[] = [
  {
    id: "demo-room-kitchen",
    household_id: DEMO_HOUSEHOLD.id,
    name: "Kitchen",
    emoji: "🍋",
    suggestion_key: "kitchen",
    sort_order: 0,
    created_at: isoDaysAgo(120),
    updated_at: isoDaysAgo(120),
  },
  {
    id: "demo-room-bathroom",
    household_id: DEMO_HOUSEHOLD.id,
    name: "Bathroom",
    emoji: "🛁",
    suggestion_key: "bathroom",
    sort_order: 1,
    created_at: isoDaysAgo(120),
    updated_at: isoDaysAgo(120),
  },
  {
    id: "demo-room-living",
    household_id: DEMO_HOUSEHOLD.id,
    name: "Living room",
    emoji: "🛋️",
    suggestion_key: "living-room",
    sort_order: 2,
    created_at: isoDaysAgo(120),
    updated_at: isoDaysAgo(120),
  },
  {
    id: "demo-room-laundry",
    household_id: DEMO_HOUSEHOLD.id,
    name: "Laundry",
    emoji: "🧺",
    suggestion_key: "laundry",
    sort_order: 3,
    created_at: isoDaysAgo(120),
    updated_at: isoDaysAgo(120),
  },
  {
    id: "demo-room-entryway",
    household_id: DEMO_HOUSEHOLD.id,
    name: "Entryway",
    emoji: "🚪",
    suggestion_key: "entryway",
    sort_order: 4,
    created_at: isoDaysAgo(120),
    updated_at: isoDaysAgo(120),
  },
  {
    id: "demo-room-balcony",
    household_id: DEMO_HOUSEHOLD.id,
    name: "Garden & balcony",
    emoji: "🌿",
    suggestion_key: "garden",
    sort_order: 5,
    created_at: isoDaysAgo(120),
    updated_at: isoDaysAgo(120),
  },
];

const roomByKey = (key: string | null) =>
  key ? (DEMO_ROOMS.find((room) => room.id === `demo-room-${key}`) ?? null) : null;

export const DEMO_MEMBERS: HouseholdMember[] = [
  {
    id: "demo-member-lil",
    household_id: DEMO_HOUSEHOLD.id,
    user_id: "demo-user-lil",
    display_name: "Alex",
    role: "admin",
    emoji: "🌿",
    color: "#628B8D",
    feed_share_mode: "items",
    feed_summary_count: 1,
    feed_summary_period: "week",
    feed_last_summary_at: null,
    created_at: isoDaysAgo(120),
  },
  {
    id: "demo-member-sam",
    household_id: DEMO_HOUSEHOLD.id,
    user_id: "demo-user-sam",
    display_name: "Sam",
    role: "adult",
    emoji: "🌞",
    color: "#C49552",
    feed_share_mode: "summary",
    feed_summary_count: 2,
    feed_summary_period: "week",
    feed_last_summary_at: isoDaysAgo(2, 18),
    created_at: isoDaysAgo(118),
  },
  {
    id: "demo-member-ada",
    household_id: DEMO_HOUSEHOLD.id,
    user_id: null,
    display_name: "Ada",
    role: "child",
    emoji: "🍋",
    color: "#B86B55",
    feed_share_mode: "items",
    feed_summary_count: 1,
    feed_summary_period: "week",
    feed_last_summary_at: null,
    created_at: isoDaysAgo(90),
  },
  {
    id: "demo-member-theo",
    household_id: DEMO_HOUSEHOLD.id,
    user_id: null,
    display_name: "Theo",
    role: "child",
    emoji: "🐾",
    color: "#7E9277",
    feed_share_mode: "items",
    feed_summary_count: 1,
    feed_summary_period: "week",
    feed_last_summary_at: null,
    created_at: isoDaysAgo(90),
  },
];

const byId = (id: string) =>
  DEMO_MEMBERS.filter((member) => member.id === id);

const lil = byId("demo-member-lil");
const sam = byId("demo-member-sam");
const ada = byId("demo-member-ada");
const theo = byId("demo-member-theo");

type DemoTaskInput = Omit<
  Task,
  | "id"
  | "household_id"
  | "created_at"
  | "updated_at"
  | "notes"
  | "room"
  | "room_id"
  | "duration_minutes"
  | "frequency_interval"
  | "frequency_unit"
  | "last_completed_at"
> & {
  roomKey?: string | null;
  createdDaysAgo?: number;
  notes?: string | null;
  durationMinutes?: number | null;
  frequencyInterval?: number | null;
  frequencyUnit?: Task["frequency_unit"];
  lastCompletedAt?: string | null;
};

function task(id: string, partial: DemoTaskInput): Task {
  return {
    id,
    household_id: DEMO_HOUSEHOLD.id,
    room_id: partial.roomKey ? `demo-room-${partial.roomKey}` : null,
    room: roomByKey(partial.roomKey ?? null),
    notes: partial.notes ?? null,
    created_at: isoDaysAgo(partial.createdDaysAgo ?? 4),
    updated_at: isoDaysAgo(0),
    title: partial.title,
    category: partial.category,
    status: partial.status,
    priority: partial.priority,
    points: partial.points,
    duration_minutes: partial.durationMinutes ?? null,
    frequency_interval: partial.frequencyInterval ?? null,
    frequency_unit: partial.frequencyUnit ?? null,
    due_date: partial.due_date,
    last_completed_at: partial.lastCompletedAt ?? null,
    created_by: partial.created_by,
    completed_by: partial.completed_by,
    completed_at: partial.completed_at,
    assignees: partial.assignees,
  };
}

export const DEMO_TASKS: Task[] = [
  task("demo-task-1", {
    title: "Wipe down the kitchen benches",
    notes: "The spray is under the sink. Don’t forget the crumbs by the toaster.",
    category: "cleaning",
    roomKey: "kitchen",
    status: "todo",
    priority: "medium",
    points: 10,
    durationMinutes: 5,
    frequencyInterval: 1,
    frequencyUnit: "day",
    due_date: dateKey(0),
    lastCompletedAt: isoDaysAgo(2, 18),
    created_by: "demo-user-lil",
    completed_by: null,
    completed_at: null,
    assignees: lil,
    createdDaysAgo: 2,
  }),
  task("demo-task-2", {
    title: "Fold and put away the laundry",
    notes: "Two baskets in the hallway. Towels go in the linen cupboard.",
    category: "laundry",
    roomKey: "laundry",
    status: "todo",
    priority: "medium",
    points: 20,
    durationMinutes: 20,
    frequencyInterval: 2,
    frequencyUnit: "day",
    due_date: dateKey(1),
    lastCompletedAt: isoDaysAgo(1, 17),
    created_by: "demo-user-sam",
    completed_by: null,
    completed_at: null,
    assignees: [...sam, ...lil],
    createdDaysAgo: 1,
  }),
  task("demo-task-3", {
    title: "Take the bins out",
    category: "cleaning",
    roomKey: "kitchen",
    status: "todo",
    priority: "high",
    points: 15,
    durationMinutes: 5,
    frequencyInterval: 3,
    frequencyUnit: "day",
    due_date: dateKey(-1),
    lastCompletedAt: isoDaysAgo(4, 19),
    created_by: "demo-user-lil",
    completed_by: null,
    completed_at: null,
    assignees: sam,
    createdDaysAgo: 3,
  }),
  task("demo-task-4", {
    title: "Water the balcony plants",
    category: "garden",
    roomKey: "balcony",
    status: "todo",
    priority: "low",
    points: 5,
    durationMinutes: 5,
    frequencyInterval: 2,
    frequencyUnit: "day",
    due_date: dateKey(0),
    lastCompletedAt: isoDaysAgo(3, 9),
    created_by: "demo-user-lil",
    completed_by: null,
    completed_at: null,
    assignees: ada,
    createdDaysAgo: 1,
  }),
  task("demo-task-5", {
    title: "Tidy the shoes by the front door",
    category: "organizing",
    roomKey: "entryway",
    status: "todo",
    priority: "low",
    points: 10,
    durationMinutes: 10,
    frequencyInterval: 1,
    frequencyUnit: "week",
    due_date: dateKey(2),
    lastCompletedAt: isoDaysAgo(11, 9),
    created_by: "demo-user-sam",
    completed_by: null,
    completed_at: null,
    assignees: theo,
    createdDaysAgo: 2,
  }),
  task("demo-task-6", {
    title: "Scrub the shower and bath",
    notes: "The cloths are in the tall cupboard.",
    category: "cleaning",
    roomKey: "bathroom",
    status: "todo",
    priority: "medium",
    points: 25,
    durationMinutes: 20,
    frequencyInterval: 1,
    frequencyUnit: "week",
    due_date: dateKey(4),
    lastCompletedAt: isoDaysAgo(2, 17),
    created_by: "demo-user-lil",
    completed_by: null,
    completed_at: null,
    assignees: [...lil, ...sam],
    createdDaysAgo: 5,
  }),
  task("demo-task-7", {
    title: "Book the plumber for the dripping tap",
    category: "maintenance",
    roomKey: null,
    status: "todo",
    priority: "high",
    points: 20,
    durationMinutes: 15,
    due_date: dateKey(3),
    created_by: "demo-user-sam",
    completed_by: null,
    completed_at: null,
    assignees: [],
    createdDaysAgo: 2,
  }),
  task("demo-task-8", {
    title: "Feed Miso and refresh her water",
    category: "pets",
    roomKey: "kitchen",
    status: "done",
    priority: "medium",
    points: 5,
    durationMinutes: 5,
    frequencyInterval: 1,
    frequencyUnit: "day",
    due_date: dateKey(0),
    lastCompletedAt: isoDaysAgo(0, 8),
    created_by: "demo-user-lil",
    completed_by: "demo-member-ada",
    completed_at: isoDaysAgo(0, 8),
    assignees: ada,
    createdDaysAgo: 1,
  }),
  task("demo-task-9", {
    title: "Do a grocery shop for the week",
    category: "kitchen",
    roomKey: "kitchen",
    status: "done",
    priority: "medium",
    points: 30,
    durationMinutes: 45,
    frequencyInterval: 1,
    frequencyUnit: "week",
    due_date: dateKey(-2),
    lastCompletedAt: isoDaysAgo(2, 18),
    created_by: "demo-user-sam",
    completed_by: "demo-member-sam",
    completed_at: isoDaysAgo(2, 18),
    assignees: sam,
    createdDaysAgo: 4,
  }),
  task("demo-task-10", {
    title: "Vacuum the living room",
    category: "cleaning",
    roomKey: "living",
    status: "done",
    priority: "low",
    points: 15,
    durationMinutes: 15,
    frequencyInterval: 1,
    frequencyUnit: "week",
    due_date: dateKey(-3),
    lastCompletedAt: isoDaysAgo(0, 7),
    created_by: "demo-user-lil",
    completed_by: "demo-member-lil",
    completed_at: isoDaysAgo(0, 7),
    assignees: lil,
    createdDaysAgo: 5,
  }),
  task("demo-task-11", {
    title: "Put away the clean dishes",
    category: "organizing",
    roomKey: "kitchen",
    status: "done",
    priority: "low",
    points: 5,
    durationMinutes: 10,
    frequencyInterval: 1,
    frequencyUnit: "day",
    due_date: dateKey(-1),
    lastCompletedAt: isoDaysAgo(1, 19),
    created_by: "demo-user-sam",
    completed_by: "demo-member-theo",
    completed_at: isoDaysAgo(1, 19),
    assignees: theo,
    createdDaysAgo: 2,
  }),
  task("demo-task-12", {
    title: "Clean the toilet",
    notes: "Toilet cleaner is in the cupboard under the sink.",
    category: "cleaning",
    roomKey: "bathroom",
    status: "todo",
    priority: "high",
    points: 20,
    durationMinutes: 10,
    frequencyInterval: 1,
    frequencyUnit: "week",
    due_date: dateKey(-4),
    lastCompletedAt: isoDaysAgo(11, 8),
    created_by: "demo-user-lil",
    completed_by: null,
    completed_at: null,
    assignees: [],
    createdDaysAgo: 12,
  }),
  task("demo-task-13", {
    title: "Mop the kitchen floor",
    category: "cleaning",
    roomKey: "kitchen",
    status: "todo",
    priority: "low",
    points: 15,
    durationMinutes: 15,
    frequencyInterval: 1,
    frequencyUnit: "week",
    due_date: dateKey(1),
    lastCompletedAt: isoDaysAgo(1, 20),
    created_by: "demo-user-sam",
    completed_by: null,
    completed_at: null,
    assignees: sam,
    createdDaysAgo: 4,
  }),
];

export const DEMO_MEMBER =
  DEMO_MEMBERS.find((member) => member.id === "demo-member-lil") ??
  DEMO_MEMBERS[0];

export const DEMO_USER = {
  id: "demo-user-lil",
  email: "lil@example.com",
  app_metadata: {},
  user_metadata: { full_name: "Alex" },
  aud: "authenticated",
  created_at: DEMO_HOUSEHOLD.created_at,
} as User;

export const DEMO_FEED: FeedPost[] = [
  {
    id: "demo-feed-1",
    household_id: DEMO_HOUSEHOLD.id,
    member_id: null,
    member: null,
    kind: "summary",
    title: "This week at The Willow House",
    body:
      "Alex finished 4 tasks (52 pts), including Reset the kitchen and Fold the laundry.\n" +
      "Sam finished 3 tasks (38 pts), including Take out the bins and Water the plants.\n" +
      "Needs the most attention: the bathroom (deep clean is waiting) and the kitchen floor.",
    task_id: null,
    created_by: null,
    created_at: isoDaysAgo(2, 8),
    hearts: ["demo-member-sam", "demo-member-lil"],
  },
  {
    id: "demo-feed-2",
    household_id: DEMO_HOUSEHOLD.id,
    member_id: "demo-member-sam",
    member:
      DEMO_MEMBERS.find((member) => member.id === "demo-member-sam") ?? null,
    kind: "share",
    title: "Sam finished Take out the bins",
    body: "Bin day handled before the truck arrived. Small win, big difference.",
    task_id: "demo-task-5",
    created_by: "demo-user-sam",
    created_at: isoDaysAgo(1, 19),
    hearts: ["demo-member-lil"],
  },
];
