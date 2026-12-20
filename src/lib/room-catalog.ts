import type { FrequencyUnit, TaskCategory } from "@/lib/types";

export type RoomTaskSuggestion = {
  title: string;
  notes?: string;
  category: TaskCategory;
  points: number;
  durationMinutes: number;
  interval: number;
  unit: FrequencyUnit;
  /** 1 = ticked to begin, 2 = add next, 3 = less often / later. */
  stage: 1 | 2 | 3;
};

export type RoomSuggestion = {
  key: string;
  name: string;
  emoji: string;
  blurb: string;
  tasks: RoomTaskSuggestion[];
};

export const ROOM_EMOJIS = [
  "🏠",
  "🛏️",
  "🧸",
  "🛁",
  "🚽",
  "🍽️",
  "🚪",
  "🍋",
  "🖥️",
  "🛋️",
  "🧺",
  "🚗",
  "🌿",
  "🐾",
  "📚",
  "📋",
  "🍲",
  "🔧",
  "📅",
  "💶",
  "🤝",
  "🧹",
];

export const STAGE_META = {
  1: {
    label: "Start here",
    description: "Ticked to get you going. Uncheck any that don't fit.",
    tone: "bg-[#e7f0ef] text-[#3f6668]",
  },
  2: {
    label: "Add next",
    description: "Good to layer in once the basics feel normal.",
    tone: "bg-[#f4f1e8] text-[#7c6744]",
  },
  3: {
    label: "Every now and then",
    description: "Deep cleans and less frequent tasks. No rush.",
    tone: "bg-[#eef1f1] text-[#526a6c]",
  },
} as const;

const t = (
  title: string,
  category: TaskCategory,
  points: number,
  durationMinutes: number,
  interval: number,
  unit: FrequencyUnit,
  stage: 1 | 2 | 3,
): RoomTaskSuggestion => ({ title, category, points, durationMinutes, interval, unit, stage });

export const ROOM_SUGGESTIONS: RoomSuggestion[] = [
  {
    key: "bedroom",
    name: "Bedroom",
    emoji: "🛏️",
    blurb: "A calmer start and end to the day.",
    tasks: [
      t("Change bedsheets", "laundry", 20, 15, 2, "week", 1),
      t("Tidy up wardrobe", "organizing", 15, 15, 1, "week", 1),
      t("Dust surfaces", "cleaning", 10, 10, 1, "week", 1),
      t("Vacuum floor", "cleaning", 15, 15, 1, "week", 2),
      t("Sweep and mop floor", "cleaning", 15, 15, 1, "week", 2),
      t("Clean bedside tables", "cleaning", 5, 5, 1, "week", 2),
      t("Organize drawers", "organizing", 15, 20, 1, "month", 2),
      t("Clean under the bed", "cleaning", 15, 15, 1, "month", 2),
      t("Clean TV", "cleaning", 5, 5, 2, "week", 3),
      t("Clean mirrors", "cleaning", 5, 5, 1, "week", 3),
      t("Clean windows", "cleaning", 20, 20, 1, "month", 3),
      t("Wash curtains", "laundry", 25, 30, 6, "month", 3),
      t("Clean light switches", "cleaning", 5, 5, 1, "month", 3),
      t("Clean baseboards", "cleaning", 15, 20, 3, "month", 3),
      t("Clean doors", "cleaning", 10, 10, 3, "month", 3),
    ],
  },
  {
    key: "childs-room",
    name: "Child's room",
    emoji: "🧸",
    blurb: "Little hands can help with these.",
    tasks: [
      t("Tidy up toys", "organizing", 10, 10, 1, "day", 1),
      t("Change bedsheets", "laundry", 20, 15, 2, "week", 1),
      t("Dust surfaces", "cleaning", 10, 10, 1, "week", 1),
      t("Tidy up wardrobe", "organizing", 15, 15, 1, "week", 2),
      t("Tidy up desk", "organizing", 10, 10, 1, "week", 2),
      t("Organize desk drawers", "organizing", 10, 15, 1, "month", 2),
      t("Organize bookshelves", "organizing", 10, 15, 1, "month", 2),
      t("Clean under the bed", "cleaning", 15, 15, 1, "month", 2),
      t("Clean bedside table", "cleaning", 5, 5, 1, "week", 2),
      t("Vacuum floor", "cleaning", 15, 15, 1, "week", 2),
      t("Sweep and mop floor", "cleaning", 15, 15, 1, "week", 3),
      t("Clean windows", "cleaning", 20, 20, 1, "month", 3),
      t("Wash curtains", "laundry", 25, 30, 6, "month", 3),
      t("Clean light switches", "cleaning", 5, 5, 1, "month", 3),
      t("Clean baseboards", "cleaning", 15, 20, 3, "month", 3),
      t("Clean doors", "cleaning", 10, 10, 3, "month", 3),
    ],
  },
  {
    key: "bathroom",
    name: "Bathroom",
    emoji: "🛁",
    blurb: "Small room, big difference when it's fresh.",
    tasks: [
      t("Clean toilet", "cleaning", 15, 10, 1, "week", 1),
      t("Clean sink", "cleaning", 10, 10, 1, "week", 1),
      t("Clean mirrors", "cleaning", 5, 5, 1, "week", 1),
      t("Clean shower", "cleaning", 20, 20, 1, "week", 2),
      t("Clean bathtub", "cleaning", 20, 20, 1, "week", 2),
      t("Sweep and mop floor", "cleaning", 10, 10, 1, "week", 2),
      t("Replace towels", "laundry", 5, 5, 1, "week", 2),
      t("Dust surfaces", "cleaning", 5, 5, 1, "week", 2),
      t("Clean bath rugs", "laundry", 10, 10, 2, "week", 2),
      t("Clean shower curtain", "cleaning", 10, 15, 1, "month", 3),
      t("Clean toilet brush", "cleaning", 5, 5, 1, "month", 3),
      t("Organize drawers", "organizing", 10, 15, 1, "month", 3),
      t("Vacuum floor", "cleaning", 10, 10, 1, "week", 3),
      t("Clean light switches", "cleaning", 5, 5, 1, "month", 3),
      t("Clean baseboards", "cleaning", 10, 15, 3, "month", 3),
      t("Clean doors", "cleaning", 10, 10, 3, "month", 3),
    ],
  },
  {
    key: "toilet",
    name: "Toilet",
    emoji: "🚽",
    blurb: "Quick tasks that keep it fresh.",
    tasks: [
      t("Clean toilet", "cleaning", 15, 10, 1, "week", 1),
      t("Clean sink", "cleaning", 10, 5, 1, "week", 1),
      t("Clean mirrors", "cleaning", 5, 5, 1, "week", 2),
      t("Sweep and mop floor", "cleaning", 10, 10, 1, "week", 2),
      t("Dust surfaces", "cleaning", 5, 5, 1, "week", 2),
      t("Clean toilet brush", "cleaning", 5, 5, 1, "month", 3),
      t("Organize drawers", "organizing", 10, 10, 1, "month", 3),
      t("Vacuum floor", "cleaning", 10, 10, 1, "week", 3),
      t("Clean light switches", "cleaning", 5, 5, 1, "month", 3),
      t("Clean doors", "cleaning", 10, 10, 3, "month", 3),
    ],
  },
  {
    key: "dining-room",
    name: "Dining room",
    emoji: "🍽️",
    blurb: "Ready for the next meal together.",
    tasks: [
      t("Clean table", "cleaning", 5, 5, 1, "day", 1),
      t("Dust surfaces", "cleaning", 10, 10, 1, "week", 1),
      t("Sweep and mop floor", "cleaning", 15, 15, 1, "week", 2),
      t("Clean chairs", "cleaning", 10, 10, 1, "week", 2),
      t("Vacuum floor", "cleaning", 10, 10, 1, "week", 2),
      t("Organize drawers", "organizing", 10, 15, 1, "month", 3),
      t("Water flowers", "garden", 5, 5, 1, "week", 3),
      t("Clean windows", "cleaning", 20, 20, 1, "month", 3),
      t("Wash curtains", "laundry", 25, 30, 6, "month", 3),
      t("Clean light switches", "cleaning", 5, 5, 1, "month", 3),
      t("Clean baseboards", "cleaning", 15, 20, 3, "month", 3),
      t("Clean doors", "cleaning", 10, 10, 3, "month", 3),
    ],
  },
  {
    key: "entryway",
    name: "Entrance",
    emoji: "🚪",
    blurb: "The first thing you see when you come home.",
    tasks: [
      t("Tidy up shoes", "organizing", 5, 5, 1, "week", 1),
      t("Sweep and mop floor", "cleaning", 10, 10, 1, "week", 1),
      t("Dust surfaces", "cleaning", 10, 10, 1, "week", 2),
      t("Tidy up wardrobe", "organizing", 15, 15, 1, "month", 2),
      t("Clean mirrors", "cleaning", 5, 5, 1, "week", 2),
      t("Vacuum floor", "cleaning", 10, 10, 1, "week", 2),
      t("Wash outerwear", "laundry", 20, 30, 3, "month", 3),
      t("Clean shoes", "cleaning", 10, 15, 1, "month", 3),
      t("Clean carpet", "cleaning", 20, 30, 3, "month", 3),
      t("Clean windows", "cleaning", 20, 20, 3, "month", 3),
      t("Wash curtains", "laundry", 25, 30, 6, "month", 3),
      t("Clean light switches", "cleaning", 5, 5, 1, "month", 3),
      t("Clean doors", "cleaning", 10, 10, 3, "month", 3),
    ],
  },
  {
    key: "kitchen",
    name: "Kitchen",
    emoji: "🍋",
    blurb: "The room that resets every day.",
    tasks: [
      t("Wipe down benches", "cleaning", 10, 10, 1, "day", 1),
      t("Clean sink", "cleaning", 5, 5, 1, "day", 1),
      t("Take out the bins", "cleaning", 5, 5, 2, "day", 1),
      t("Sweep and mop floor", "cleaning", 15, 15, 1, "week", 2),
      t("Clean stovetop", "cleaning", 10, 10, 1, "week", 2),
      t("Clean microwave", "cleaning", 10, 10, 1, "week", 2),
      t("Dust surfaces", "cleaning", 10, 10, 1, "week", 2),
      t("Clean the bin", "cleaning", 10, 10, 2, "week", 2),
      t("Vacuum floor", "cleaning", 10, 10, 1, "week", 2),
      t("Clean fridge", "cleaning", 25, 30, 1, "month", 2),
      t("Clean dishwasher", "cleaning", 10, 10, 1, "month", 3),
      t("Clean oven inside", "cleaning", 35, 45, 3, "month", 3),
      t("Clean oven outside", "cleaning", 10, 10, 1, "month", 3),
      t("Clean kitchen hood", "cleaning", 20, 20, 1, "month", 3),
      t("Clean freezer", "cleaning", 30, 40, 3, "month", 3),
      t("Clean coffee machine", "cleaning", 10, 10, 1, "month", 3),
      t("Clean kettle", "cleaning", 10, 10, 1, "month", 3),
      t("Clean lower drawers", "cleaning", 20, 25, 3, "month", 3),
      t("Clean upper drawers", "cleaning", 20, 25, 3, "month", 3),
      t("Organize drawers", "organizing", 15, 20, 1, "month", 3),
      t("Clean windows", "cleaning", 20, 20, 1, "month", 3),
      t("Wash curtains", "laundry", 25, 30, 6, "month", 3),
      t("Clean light switches", "cleaning", 5, 5, 1, "month", 3),
      t("Clean baseboards", "cleaning", 15, 20, 3, "month", 3),
    ],
  },
  {
    key: "office",
    name: "Office",
    emoji: "🖥️",
    blurb: "A clear desk makes the work lighter.",
    tasks: [
      t("Tidy up desk", "organizing", 10, 10, 1, "week", 1),
      t("Dust surfaces", "cleaning", 10, 10, 1, "week", 1),
      t("Vacuum floor", "cleaning", 10, 10, 1, "week", 2),
      t("Organize desk drawer", "organizing", 10, 15, 1, "month", 2),
      t("Clean computer", "cleaning", 10, 10, 2, "week", 2),
      t("Sweep and mop floor", "cleaning", 15, 15, 2, "week", 2),
      t("Organize bookshelves", "organizing", 15, 20, 1, "month", 3),
      t("Organize shelves", "organizing", 15, 20, 1, "month", 3),
      t("Clean windows", "cleaning", 20, 20, 1, "month", 3),
      t("Wash curtains", "laundry", 25, 30, 6, "month", 3),
      t("Clean light switches", "cleaning", 5, 5, 1, "month", 3),
      t("Clean baseboards", "cleaning", 15, 20, 3, "month", 3),
    ],
  },
  {
    key: "living-room",
    name: "Living room",
    emoji: "🛋️",
    blurb: "The room everyone shares, so everyone resets it.",
    tasks: [
      t("Tidy up couch", "organizing", 5, 5, 1, "day", 1),
      t("Dust surfaces", "cleaning", 10, 10, 1, "week", 1),
      t("Vacuum floor", "cleaning", 15, 15, 1, "week", 1),
      t("Sweep and mop floor", "cleaning", 15, 15, 1, "week", 2),
      t("Clean TV", "cleaning", 5, 5, 2, "week", 2),
      t("Water flowers", "garden", 5, 5, 1, "week", 2),
      t("Organize shelves", "organizing", 15, 20, 1, "month", 3),
      t("Clean under the couch", "cleaning", 15, 20, 1, "month", 3),
      t("Clean couch", "cleaning", 20, 25, 1, "month", 3),
      t("Clean windows", "cleaning", 20, 20, 1, "month", 3),
      t("Wash curtains", "laundry", 25, 30, 6, "month", 3),
      t("Clean light switches", "cleaning", 5, 5, 1, "month", 3),
      t("Clean baseboards", "cleaning", 15, 20, 3, "month", 3),
    ],
  },
  {
    key: "laundry",
    name: "Laundry",
    emoji: "🧺",
    blurb: "Keep the pile from becoming a mountain.",
    tasks: [
      t("Wash and dry clothes", "laundry", 15, 20, 2, "day", 1),
      t("Fold and put away clothes", "laundry", 15, 20, 2, "day", 1),
      t("Sweep and mop floor", "cleaning", 10, 10, 1, "week", 2),
      t("Tidy up shelves", "organizing", 10, 10, 2, "week", 2),
      t("Dust surfaces", "cleaning", 10, 10, 2, "week", 2),
      t("Clean washing machine", "cleaning", 15, 20, 1, "month", 3),
      t("Tidy above the washing machine", "organizing", 5, 5, 1, "week", 3),
      t("Clean dryer", "cleaning", 15, 20, 1, "month", 3),
      t("Tidy above the dryer", "organizing", 5, 5, 1, "week", 3),
      t("Vacuum floor", "cleaning", 10, 10, 1, "week", 3),
      t("Clean light switches", "cleaning", 5, 5, 1, "month", 3),
      t("Clean baseboards", "cleaning", 10, 15, 3, "month", 3),
    ],
  },
  {
    key: "garage",
    name: "Garage",
    emoji: "🚗",
    blurb: "A little order goes a long way.",
    tasks: [
      t("Tidy up shelves", "organizing", 20, 30, 1, "month", 1),
      t("Sweep floor", "cleaning", 15, 20, 1, "month", 2),
      t("Vacuum the car", "cleaning", 20, 30, 1, "month", 2),
      t("Clean the car", "cleaning", 30, 45, 1, "month", 3),
    ],
  },
  {
    key: "garden",
    name: "Garden",
    emoji: "🌿",
    blurb: "Fresh air, small habits, big payoff.",
    tasks: [
      t("Water plants", "garden", 10, 15, 2, "day", 1),
      t("Remove leaves", "garden", 20, 30, 1, "week", 2),
      t("Sweep the porch", "cleaning", 10, 15, 1, "week", 2),
      t("Mow lawn", "garden", 30, 45, 2, "week", 2),
      t("Clean outdoor table", "cleaning", 10, 10, 1, "month", 3),
      t("Clean outdoor chairs", "cleaning", 15, 20, 1, "month", 3),
      t("Clean barbecue", "cleaning", 25, 30, 3, "month", 3),
    ],
  },
  {
    key: "household-management",
    name: "Household management",
    emoji: "📋",
    blurb: "The invisible work that keeps the home running.",
    tasks: [
      t("Plan the week ahead", "organizing", 10, 15, 1, "week", 1),
      t("Check supplies and make a list", "organizing", 10, 10, 1, "week", 1),
      t("Keep track of what’s running low", "organizing", 5, 5, 1, "week", 1),
      t("Notice what needs doing and add it", "organizing", 5, 5, 1, "week", 1),
      t("Restock household essentials", "other", 10, 20, 1, "week", 2),
      t("Sort post and paperwork", "organizing", 10, 10, 1, "week", 2),
      t("Tidy shared storage", "organizing", 15, 20, 1, "month", 2),
      t("Return or exchange items", "other", 10, 20, 1, "month", 3),
      t("Review household routines", "organizing", 10, 15, 1, "month", 3),
    ],
  },
  {
    key: "meals-and-food",
    name: "Meals and food",
    emoji: "🍲",
    blurb: "Planning, shopping and keeping everyone fed.",
    tasks: [
      t("Plan meals", "kitchen", 10, 15, 1, "week", 1),
      t("Make grocery list", "kitchen", 5, 10, 1, "week", 1),
      t("Do grocery shopping", "kitchen", 20, 45, 1, "week", 1),
      t("Put groceries away", "kitchen", 10, 15, 1, "week", 1),
      t("Prep food for the week", "kitchen", 20, 45, 1, "week", 2),
      t("Check fridge for leftovers/expiry", "kitchen", 5, 10, 1, "week", 2),
      t("Plan packed lunches/snacks", "kitchen", 10, 15, 1, "week", 2),
      t("Take out bins/recycling", "cleaning", 5, 5, 2, "week", 2),
      t("Clean out pantry", "cleaning", 15, 20, 1, "month", 3),
    ],
  },
  {
    key: "maintenance",
    name: "Maintenance",
    emoji: "🔧",
    blurb: "Small fixes before they become big ones.",
    tasks: [
      t("Take out rubbish and recycling", "cleaning", 5, 5, 2, "week", 1),
      t("Replace light bulbs/batteries", "maintenance", 10, 10, 1, "month", 2),
      t("Check smoke/CO alarms", "maintenance", 5, 5, 1, "month", 2),
      t("Handle small repairs", "maintenance", 20, 30, 1, "month", 2),
      t("Book tradesperson/repair", "maintenance", 10, 15, 3, "month", 3),
      t("Check heating/filters", "maintenance", 10, 15, 3, "month", 3),
      t("Tidy tools and supplies", "organizing", 15, 20, 3, "month", 3),
    ],
  },
  {
    key: "social-and-calendar",
    name: "Social and calendar",
    emoji: "📅",
    blurb: "Birthdays, plans and the things that keep people connected.",
    tasks: [
      t("Check the week’s appointments", "other", 5, 10, 1, "week", 1),
      t("Plan family activities", "other", 10, 15, 1, "week", 2),
      t("Buy/send birthday cards or gifts", "other", 10, 20, 1, "month", 2),
      t("Reply to messages/invitations", "other", 5, 10, 1, "week", 2),
      t("Plan celebrations/holidays", "other", 20, 30, 3, "month", 3),
      t("Organize school/kids events", "other", 15, 20, 1, "month", 3),
    ],
  },
  {
    key: "money-and-admin",
    name: "Money and admin",
    emoji: "💶",
    blurb: "Bills, forms and life admin — made visible.",
    tasks: [
      t("Pay bills", "other", 10, 15, 1, "month", 1),
      t("Check bank/accounts", "other", 10, 10, 1, "week", 2),
      t("File important documents", "organizing", 10, 15, 1, "month", 2),
      t("Handle insurance/admin forms", "other", 15, 25, 1, "month", 3),
      t("Review subscriptions", "other", 10, 15, 3, "month", 3),
      t("Prepare taxes/paperwork", "other", 25, 45, 1, "year", 3),
    ],
  },
  {
    key: "pets-and-plants",
    name: "Pets and plants",
    emoji: "🐾",
    blurb: "The little lives that depend on you.",
    tasks: [
      t("Feed pets", "pets", 5, 5, 1, "day", 1),
      t("Refresh water bowls", "pets", 5, 5, 1, "day", 1),
      t("Water houseplants", "garden", 5, 10, 1, "week", 1),
      t("Walk/exercise pet", "pets", 15, 30, 1, "day", 2),
      t("Clean litter tray/pet area", "pets", 10, 10, 2, "week", 2),
      t("Groom/brush pet", "pets", 10, 15, 1, "week", 3),
      t("Book vet/grooming appointment", "pets", 10, 15, 3, "month", 3),
      t("Check plants for care/repotting", "garden", 10, 15, 1, "month", 3),
    ],
  },
  {
    key: "caregiving",
    name: "Caregiving",
    emoji: "🤝",
    blurb: "Care for kids, elders or anyone who needs support.",
    tasks: [
      t("Prepare school/day bags", "other", 10, 10, 1, "day", 1),
      t("Check homework/school notes", "other", 10, 15, 1, "day", 2),
      t("Book/check appointments", "other", 10, 15, 1, "month", 2),
      t("Refill medicines/supplies", "other", 10, 15, 1, "month", 2),
      t("Plan pickups/drop-offs", "other", 10, 10, 1, "week", 2),
      t("Check in with family member", "other", 10, 15, 1, "week", 3),
      t("Organize care paperwork", "organizing", 15, 20, 1, "month", 3),
    ],
  },
];

export function suggestionForRoomName(name: string) {
  const normalized = name.trim().toLowerCase();
  return ROOM_SUGGESTIONS.find(
    (room) => room.name.toLowerCase() === normalized || room.key === normalized,
  );
}

/** The ready-made picklist an area came from, even after a rename or copy. */
export function suggestionForKey(key: string | null | undefined) {
  if (!key) return undefined;
  return ROOM_SUGGESTIONS.find((room) => room.key === key);
}

export type TaskTemplate = {
  title: string;
  category: TaskCategory;
  points: number;
  durationMinutes: number;
  interval: number;
  unit: FrequencyUnit;
};

/**
 * A tiny on-device shortcut: if someone types a job the house already knows,
 * offer the researched effort, duration and cadence as a starting point.
 */
export function suggestTaskTemplate(value: string): TaskTemplate | null {
  const needle = value.trim().toLowerCase();
  if (needle.length < 3) return null;

  let best: { score: number; template: TaskTemplate } | null = null;
  for (const room of ROOM_SUGGESTIONS) {
    for (const task of room.tasks) {
      const title = task.title.toLowerCase();
      let score = 0;
      if (title === needle) score = 3;
      else if (title.includes(needle) || needle.includes(title)) score = 2;
      else {
        const words = needle.split(/\s+/).filter((word) => word.length > 3);
        const hits = words.filter((word) => title.includes(word)).length;
        if (words.length > 0 && hits / words.length >= 0.6) score = 1;
      }
      if (score > 0 && (!best || score > best.score)) {
        best = {
          score,
          template: {
            title: task.title,
            category: task.category,
            points: task.points,
            durationMinutes: task.durationMinutes,
            interval: task.interval,
            unit: task.unit,
          },
        };
      }
    }
  }

  return best?.template ?? null;
}
