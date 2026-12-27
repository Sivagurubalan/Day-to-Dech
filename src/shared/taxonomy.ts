export const TASK_CATEGORIES = [
  "health",
  "work",
  "focus",
  "chores",
  "admin",
  "social",
] as const;

export type TaskCategory = (typeof TASK_CATEGORIES)[number];

export interface CategoryMetadata {
  label: string;
  icon: string;
  color: string;
  description: string;
}

export const CATEGORY_META: Record<TaskCategory, CategoryMetadata> = {
  health: {
    label: "Health & Vitals",
    icon: "heart-pulse",
    color: "#DC2626",
    description: "Medication, hydration, stretching, and physical wellness",
  },
  work: {
    label: "Deep Work",
    icon: "briefcase",
    color: "#2563EB",
    description: "Core career tasks, coding, client deliverables, and projects",
  },
  focus: {
    label: "Focus & Learning",
    icon: "book-open",
    color: "#0D9488",
    description: "Reading, studying, quiet thinking, and skill sharpening",
  },
  chores: {
    label: "Daily Chores",
    icon: "home",
    color: "#16A34A",
    description: "Meal prep, tidy space, laundry, and daily maintenance",
  },
  admin: {
    label: "Admin & Life Ops",
    icon: "file-text",
    color: "#D97706",
    description: "Bills, inbox zero, appointments, and taxes",
  },
  social: {
    label: "Social & Family",
    icon: "users",
    color: "#475569",
    description: "Catchups, check-ins with loved ones, and community",
  },
};

export type PriorityTier = "critical" | "important" | "routine";

export interface PriorityMetadata {
  label: string;
  color: string;
  escalationPolicy: string;
}

export const PRIORITY_META: Record<PriorityTier, PriorityMetadata> = {
  critical: {
    label: "Critical",
    color: "#DC2626",
    escalationPolicy: "Nudge -> 2 min reminder -> Trusted Caregiver Escalation",
  },
  important: {
    label: "Important",
    color: "#D97706",
    escalationPolicy: "Nudge -> Repeat after 15 min snooze",
  },
  routine: {
    label: "Routine",
    color: "#475569",
    escalationPolicy: "Standard notification badge, silent in quiet hours",
  },
};
