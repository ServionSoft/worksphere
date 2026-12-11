"use client";

import { useEffect, useId, useState } from "react";
import { CalendarDays, Minus, Plus } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { dayKey } from "@/components/gantt/gantt-scale";
import { formatDate, formatShortDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const PROGRESS_PRESETS = [0, 25, 50, 75, 100] as const;

function clampProgress(n: number) {
  return Math.min(100, Math.max(0, Math.round(n)));
}

/** Normalize any stored date to YYYY-MM-DD for `<input type="date">`. */
function toDateInputValue(iso: string | null | undefined): string {
  return dayKey(iso) || "";
}

function DatePreview({ iso }: { iso: string }) {
  if (!iso) return null;
  return (
    <p className="text-[11px] font-medium tabular-nums text-foreground">
      {formatDate(iso)}
    </p>
  );
}

export function GanttProgressCell({
  value,
  disabled,
  accent = "violet",
  ariaLabel,
  onCommit,
}: {
  value: number;
  disabled?: boolean;
  accent?: "violet" | "amber";
  ariaLabel: string;
  onCommit: (next: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(clampProgress(value));
  const fill =
    accent === "amber" ? "bg-amber-500" : "bg-violet-500";

  useEffect(() => {
    if (!open) setDraft(clampProgress(value));
  }, [value, open]);

  if (disabled) {
    return (
      <div className="flex w-full flex-col justify-center gap-0.5 px-1.5">
        <span className="text-[10px] font-medium tabular-nums text-muted-foreground">
          {clampProgress(value)}%
        </span>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className={cn("h-full rounded-full", fill)}
            style={{ width: `${clampProgress(value)}%` }}
          />
        </div>
      </div>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        disabled={disabled}
        aria-label={ariaLabel}
        className={cn(
          "flex h-8 w-full flex-col justify-center gap-0.5 rounded-md px-1.5 text-left outline-none transition-colors",
          "hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-sky-400/50"
        )}
      >
        <span className="text-[10px] font-semibold tabular-nums text-foreground">
          {clampProgress(value)}%
        </span>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className={cn("h-full rounded-full transition-[width] duration-150", fill)}
            style={{ width: `${clampProgress(value)}%` }}
          />
        </div>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-56 gap-3 p-3" sideOffset={6}>
        <PopoverHeader>
          <PopoverTitle className="text-xs">Progress</PopoverTitle>
        </PopoverHeader>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:bg-muted"
            aria-label="Decrease progress"
            onClick={() => setDraft((d) => clampProgress(d - 5))}
          >
            <Minus className="size-3.5" />
          </button>
          <div className="min-w-0 flex-1">
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={draft}
              aria-label={ariaLabel}
              className="h-2 w-full cursor-pointer accent-violet-600"
              onChange={(e) => setDraft(clampProgress(Number(e.target.value)))}
            />
            <div className="mt-1 text-center text-sm font-semibold tabular-nums">
              {draft}%
            </div>
          </div>
          <button
            type="button"
            className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:bg-muted"
            aria-label="Increase progress"
            onClick={() => setDraft((d) => clampProgress(d + 5))}
          >
            <Plus className="size-3.5" />
          </button>
        </div>
        <div className="flex flex-wrap gap-1">
          {PROGRESS_PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              className={cn(
                "rounded-md px-2 py-1 text-[10px] font-medium tabular-nums transition-colors",
                draft === p
                  ? "bg-violet-600 text-white"
                  : "bg-muted text-muted-foreground hover:bg-muted/80"
              )}
              onClick={() => setDraft(p)}
            >
              {p}%
            </button>
          ))}
        </div>
        <button
          type="button"
          className="h-8 w-full rounded-md bg-violet-600 text-xs font-semibold text-white hover:bg-violet-700"
          onClick={() => {
            onCommit(draft);
            setOpen(false);
          }}
        >
          Save {draft}%
        </button>
      </PopoverContent>
    </Popover>
  );
}

export function GanttDateCell({
  value,
  disabled,
  ariaLabel,
  emptyLabel = "Set date",
  onCommit,
  inputKey,
  /** When set, popover edits Start + End together (better task UX). */
  range,
}: {
  value: string | null | undefined;
  disabled?: boolean;
  ariaLabel: string;
  emptyLabel?: string;
  onCommit: (isoDate: string) => void;
  inputKey?: string;
  range?: {
    start: string | null | undefined;
    end: string | null | undefined;
    onCommitRange: (start: string, end: string) => void;
  };
}) {
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const current = toDateInputValue(value);
  const hasValue = Boolean(current);
  const [draft, setDraft] = useState(current);
  const [draftStart, setDraftStart] = useState(
    toDateInputValue(range?.start)
  );
  const [draftEnd, setDraftEnd] = useState(toDateInputValue(range?.end));

  useEffect(() => {
    if (!open) {
      setDraft(current);
      setDraftStart(toDateInputValue(range?.start));
      setDraftEnd(toDateInputValue(range?.end));
    }
  }, [open, current, range?.start, range?.end]);

  if (disabled) {
    return (
      <span className="px-1.5 text-[11px] tabular-nums text-muted-foreground">
        {hasValue ? formatShortDate(current) : "—"}
      </span>
    );
  }

  const canApplyRange = Boolean(draftStart && draftEnd);
  const canApplySingle = Boolean(draft);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        disabled={disabled}
        aria-label={ariaLabel}
        aria-controls={inputId}
        className={cn(
          "flex h-8 w-full items-center justify-between gap-1 rounded-md px-1.5 text-left outline-none transition-colors",
          "hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-sky-400/50",
          hasValue ? "text-foreground" : "text-muted-foreground"
        )}
      >
        <span className="truncate text-[11px] font-medium tabular-nums">
          {hasValue ? formatShortDate(current) : emptyLabel}
        </span>
        <CalendarDays className="size-3 shrink-0 opacity-50" />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 gap-3 p-3" sideOffset={6}>
        <PopoverHeader>
          <PopoverTitle className="text-xs">
            {range ? "Schedule dates" : ariaLabel}
          </PopoverTitle>
        </PopoverHeader>
        {range ? (
          <div className="grid gap-3">
            <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">
              Start
              <input
                id={`${inputId}-start`}
                type="date"
                value={draftStart}
                onChange={(e) => {
                  const next = e.target.value;
                  setDraftStart(next);
                  if (next && draftEnd && draftEnd < next) setDraftEnd(next);
                }}
                className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50"
              />
              <DatePreview iso={draftStart} />
            </label>
            <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">
              End / Deadline
              <input
                id={`${inputId}-end`}
                type="date"
                value={draftEnd}
                min={draftStart || undefined}
                onChange={(e) => setDraftEnd(e.target.value)}
                className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50"
              />
              <DatePreview iso={draftEnd} />
            </label>
            <button
              type="button"
              disabled={!canApplyRange}
              className="h-8 w-full rounded-md bg-violet-600 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-40"
              onClick={() => {
                if (!draftStart || !draftEnd) return;
                range.onCommitRange(draftStart, draftEnd);
                setOpen(false);
              }}
            >
              Apply dates
            </button>
          </div>
        ) : (
          <div className="grid gap-3">
            <input
              key={inputKey || inputId}
              id={inputId}
              type="date"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50"
            />
            <DatePreview iso={draft} />
            <button
              type="button"
              disabled={!canApplySingle}
              className="h-8 w-full rounded-md bg-violet-600 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-40"
              onClick={() => {
                if (!draft) return;
                onCommit(draft);
                setOpen(false);
              }}
            >
              Apply
            </button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
