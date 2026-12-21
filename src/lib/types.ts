export type HouseholdRole = "admin" | "adult" | "child";
export type TaskStatus = "todo" | "in_progress" | "done";
export type TaskPriority = "low" | "medium" | "high";
export type TaskCategory =
  | "cleaning"
  | "kitchen"
  | "laundry"
  | "maintenance"
  | "organizing"
  | "pets"
  | "garden"
  | "other";

export type CreatePolicy = "everyone" | "adults" | "admins";
export type EditPolicy = "everyone" | "creator" | "admins";
export type CompletePolicy = "everyone" | "assignees" | "admins";

export type FrequencyUnit = "day" | "week" | "month" | "year";

export type FeedFrequency = "daily" | "weekly" | "off";

export type FeedAutopost = "instant" | "daily" | "off";

export type FeedPostKind = "summary" | "share";

export type MemberFeedShareMode = "items" | "summary" | "off";

export type MemberFeedSummaryPeriod = "day" | "week";

export type FeedHeart = {
  member_id: string;
};

export type CompletionRecord = {
  id: string;
  title: string;
  points: number;
  completed_at: string | null;
  completed_by: string | null;
  room_id: string | null;
};

export type FeedPost = {
  id: string;
  household_id: string;
  member_id: string | null;
  member: HouseholdMember | null;
  kind: FeedPostKind;
  title: string;
  body: string | null;
  task_id: string | null;
  created_by: string | null;
  created_at: string;
  hearts: string[];
};

export type TaskFrequency = {
  interval: number;
  unit: FrequencyUnit;
};

export type HeatTone = "cool" | "warming" | "warm" | "hot" | "critical";

export type TaskHeat = {
  score: number;
  tone: HeatTone;
  label: string;
  daysOverdue: number;
  lastDoneLabel: string;
  /** Expected recurrence cycles passed since the due date. */
  missedCycles?: number;
  /** Continuous cycles overdue (can be fractional). */
  overdueCycles?: number;
  /** This responsibility is tied to a named weekday/month day. */
  fixedDay?: boolean;
  /** A fixed-day responsibility whose required day has passed incomplete. */
  missedFixedDay?: boolean;
  /** A fixed-day responsibility whose required day is today. */
  onFixedDay?: boolean;
};

export type Room = {
  id: string;
  household_id: string;
  name: string;
  emoji: string;
  /** Which ready-made room picklist this area came from, if any. */
  suggestion_key?: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type Household = {
  id: string;
  name: string;
  owner_id: string;
  invite_code: string;
  task_create_policy: CreatePolicy;
  task_edit_policy: EditPolicy;
  task_complete_policy: CompletePolicy;
  setup_completed_at: string | null;
  last_reviewed_at: string | null;
  show_kids_corner: boolean;
  feed_frequency: FeedFrequency;
  feed_last_summarised_at: string | null;
  /** How finished jobs reach the feed: instantly, in a daily update, or never. */
  feed_autopost: FeedAutopost;
  /** Hour (0–23, household/request timezone) for the daily update. */
  feed_autopost_hour: number;
  feed_last_autopost_at: string | null;
  /** Daily housework budget in minutes. null means "plan the whole day". */
  plan_minutes: number | null;
  /** When false, points/fairness UI is hidden (tasks/kids still work). */
  fairness_enabled?: boolean;
  created_at: string;
};

export type HouseholdMember = {
  id: string;
  household_id: string;
  user_id: string | null;
  display_name: string;
  role: HouseholdRole;
  emoji: string;
  color: string;
  /** Household-defined expected share of responsibility (adults). null = not set. */
  agreed_share_pct?: number | null;
  /** Per-member feed sharing choice: each finished task, summary, or manual only. */
  feed_share_mode?: MemberFeedShareMode | null;
  feed_summary_count?: number | null;
  feed_summary_period?: MemberFeedSummaryPeriod | null;
  feed_last_summary_at?: string | null;
  created_at: string;
};

export type Task = {
  id: string;
  household_id: string;
  room_id: string | null;
  room: Room | null;
  title: string;
  notes: string | null;
  category: TaskCategory;
  status: TaskStatus;
  /** Kept for older rows. Priority shown in the app is derived from rhythm. */
  priority: TaskPriority;
  points: number;
  duration_minutes: number | null;
  frequency_interval: number | null;
  frequency_unit: FrequencyUnit | null;
  due_date: string | null;
  last_completed_at: string | null;
  /**
   * A fixed day in the rhythm. `frequency_weekday` is 0 (Sunday) to 6
   * (Saturday); `frequency_monthday` is 1–31. They are optional so the app
   * still works before the scheduling migration is applied.
   */
  frequency_weekday?: number | null;
  frequency_monthday?: number | null;
  created_by: string;
  completed_by: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  assignees: HouseholdMember[];
};

export type KidReward = {
  id: string;
  household_id: string;
  member_id: string;
  title: string;
  emoji: string;
  stars: number;
  claimed_at: string | null;
  claimed_by: string | null;
  created_by: string | null;
  created_at: string;
};

export type HouseholdVacation = {
  id: string;
  household_id: string;
  /** null means the whole household is away. */
  member_id: string | null;
  starts_on: string;
  ends_on: string;
  created_by: string | null;
  created_at: string;
};

export type RoomSetupTaskInput = {
  /** Existing task id when editing a previously configured job. */
  taskId?: string;
  title: string;
  notes?: string | null;
  category: TaskCategory;
  points: number;
  durationMinutes: number | null;
  frequencyInterval: number | null;
  frequencyUnit: FrequencyUnit | null;
  /** 1 = start this week, 2 = next week, 3 = in a fortnight. */
  stage: 1 | 2 | 3;
  assigneeIds: string[];
  /**
   * Where the job starts on its rhythm. Back-dating this makes a job arrive
   * already due without ever setting a manual priority.
   */
  lastCompletedAt?: string | null;
};

export type RoomSetupRoomInput = {
  /** Existing room id when editing a previously configured area. */
  roomId?: string;
  name: string;
  emoji: string;
  /** Picklist source copied from the original area when duplicating. */
  suggestionKey?: string | null;
  tasks: RoomSetupTaskInput[];
};

export type RoomSetupPayload = {
  rooms: RoomSetupRoomInput[];
  /** Existing tasks explicitly retired during a rhythm check. */
  removedTaskIds?: string[];
};

export type TaskMovement = {
  taskId: string;
  status: TaskStatus;
  completedBy: string | null;
  completedAt: string | null;
};

export type ActionState = {
  error?: string;
  success?: string;
} | null;

export type FairnessCheckin = {
  id: string;
  household_id: string;
  member_id: string;
  period_key: string;
  perceived: Record<string, number>;
  created_at: string;
  updated_at?: string;
};

export type MemberStats = {
  member: HouseholdMember;
  completedPoints: number;
  completedCount: number;
  openLoad: number;
  openCount: number;
  allTimePoints: number;
};

export type HouseholdPulse = {
  openTasks: number;
  unassignedTasks: number;
  openPoints: number;
  doneThisWeek: number;
  pointsThisWeek: number;
  balanceScore: number;
  nextDue: Task | null;
};
