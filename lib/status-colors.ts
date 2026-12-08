import type { TaskStatus } from "@/lib/types";
import type { MilestoneLifecycle } from "@/lib/milestone-completion";

/** Jira-like operational palette — soft fills, clear meaning. */
export const phaseRailClass: Record<MilestoneLifecycle["label"], string> = {
  DONE: "border-l-emerald-500",
  Delivered: "border-l-sky-500",
  "Awaiting payment": "border-l-amber-500",
  "In progress": "border-l-sky-500",
  Upcoming: "border-l-slate-300",
  Missed: "border-l-red-500",
};

export const phaseBarClass: Record<MilestoneLifecycle["label"], string> = {
  DONE: "bg-emerald-500",
  Delivered: "bg-sky-500",
  "Awaiting payment": "bg-amber-500",
  "In progress": "bg-sky-500",
  Upcoming: "bg-slate-300",
  Missed: "bg-red-500",
};

export const phaseToneBg: Record<MilestoneLifecycle["label"], string> = {
  DONE: "bg-emerald-500/[0.04]",
  Delivered: "bg-sky-500/[0.04]",
  "Awaiting payment": "bg-amber-500/[0.05]",
  "In progress": "bg-sky-500/[0.06]",
  Upcoming: "",
  Missed: "bg-red-500/[0.04]",
};

export const taskBarClass: Record<TaskStatus, string> = {
  todo: "bg-slate-400",
  in_progress: "bg-sky-500",
  review: "bg-amber-500",
  done: "bg-emerald-500",
  blocked: "bg-red-400",
};

export const taskChipClass: Record<TaskStatus, string> = {
  todo: "bg-slate-50 text-slate-700 border-slate-200",
  in_progress: "bg-sky-50 text-sky-800 border-sky-200",
  review: "bg-amber-50 text-amber-900 border-amber-200",
  done: "bg-emerald-50 text-emerald-800 border-emerald-200",
  blocked: "bg-red-50 text-red-700 border-red-200",
};

export const boardColumnTint: Record<TaskStatus, string> = {
  todo: "bg-slate-50/80",
  in_progress: "bg-sky-50/70",
  review: "bg-amber-50/70",
  blocked: "bg-red-50/60",
  done: "bg-emerald-50/70",
};
