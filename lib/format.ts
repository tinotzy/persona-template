import type { Template } from "@/lib/data/types";

/** 25.451 -> "0:25" */
export function formatDuration(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return null;
  const total = Math.round(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** 25.451 -> "25.5s" */
export function formatSeconds(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds)) return null;
  if (seconds < 10) return `${seconds.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}s`;
  return `${seconds.toFixed(1)}s`;
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

export function formatDimensions(width: number | null, height: number | null): string | null {
  if (width === null || height === null) return null;
  return `${width} × ${height}`;
}

export function slotLabel(slots: number | null): string | null {
  if (slots === null) return null;
  return slots === 1 ? "1 photo slot" : `${slots} photo slots`;
}

export function titleOf(template: Pick<Template, "title" | "id">): string {
  return template.title || `Template #${template.id}`;
}

export function initialsOf(value: string | null): string {
  if (!value) return "??";
  const cleaned = value.replace(/[^a-zA-Z0-9]/g, "");
  return (cleaned.slice(0, 2) || "??").toUpperCase();
}

/** Safe display for upstream handles: strip a leading @ if the source already has one. */
export function handleOf(handle: string | null): string | null {
  if (!handle) return null;
  return handle.startsWith("@") ? handle : `@${handle}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function unique<T>(items: T[]): T[] {
  return Array.from(new Set(items));
}
