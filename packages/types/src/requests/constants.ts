import type { Status } from "./status.js";

// Legacy category metadata remains as a visual fallback for existing keys.
// Workspace-managed category names are loaded from request_categories.
export const categoryLabel: Record<string, string> = {
    video_production: "Video production",
    video_shooting: "Video shooting",
    graphic_design: "Graphic design",
    event: "Event",
    education: "Education",
};

export const statusLabel: Record<Status, string> = {
    not_started: "Not started",
    in_progress: "In progress",
    completed: "Completed",
    archived: "Archived",
};

// ─── Colors ────────────────────────────────────────────

export const statusColor = {
    not_started: "gray",
    in_progress: "yellow",
    completed: "green",
    archived: "gray",
} as const satisfies Record<Status, string>;

export const categoryColor: Record<string, "orange" | "purple" | "blue" | "green" | "gray"> = {
    video_production: "orange",
    video_shooting: "orange",
    graphic_design: "purple",
    event: "blue",
    education: "green",
};

export const eventColorMap: Record<string, string> = {
    red: "bg-error text-error",
    orange: "bg-warning text-warning",
    yellow: "bg-warning text-warning",
    green: "bg-success text-success",
    blue: "bg-utility-blue-50 text-utility-blue-700",
    purple: "bg-brand text-brand",
    gray: "bg-secondary text-tertiary",
};

// ─── Groups ────────────────────────────────────────────

export const statusGroups = [
    { key: "not_started", label: "Not started", color: "gray" },
    { key: "in_progress", label: "In progress", color: "yellow" },
    { key: "completed", label: "Completed", color: "green" },
] as const;

export function getCategoryLabel(category: string, managedName?: string): string {
    return managedName ?? categoryLabel[category] ?? category.replaceAll("_", " ").replace(/\b\w/g, (character) => character.toUpperCase());
}
