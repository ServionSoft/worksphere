"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CalendarDays, Minus, Plus } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { formatShortDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const PROGRESS_PRESETS = [0, 25, 50, 75, 100] as const;

function clampProgress(n: number) {
  return Math.min(100, Math.max(0, Math.round(n)));
}

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  return iso.slice(0, 10);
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
}: {
  value: string | null | undefined;
  disabled?: boolean;
  ariaLabel: string;
  emptyLabel?: string;
  onCommit: (isoDate: string) => void;
  /** Stable identity so React never reuses this input across rows. */
  inputKey?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const current = toDateInputValue(value);
  const hasValue = Boolean(current);

  if (disabled) {
    return (
      <span className="px-1.5 text-[11px] tabular-nums text-muted-foreground">
        {hasValue ? formatShortDate(String(value)) : "—"}
      </span>
    );
  }

  return (
    <div className="relative w-full px-0.5">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-controls={inputId}
        disabled={disabled}
        className={cn(
          "flex h-8 w-full items-center justify-between gap-1 rounded-md px-1.5 text-left outline-none transition-colors",
          "hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-sky-400/50",
          hasValue ? "text-foreground" : "text-muted-foreground"
        )}
        onClick={() => {
          const el = inputRef.current;
          if (!el) return;
          try {
            el.showPicker();
          } catch {
            el.click();
          }
        }}
      >
        <span className="truncate text-[11px] font-medium tabular-nums">
          {hasValue ? formatShortDate(String(value)) : emptyLabel}
        </span>
        <CalendarDays className="size-3 shrink-0 opacity-50" />
      </button>
      <input
        key={inputKey || inputId}
        id={inputId}
        ref={inputRef}
        type="date"
        name={inputKey || inputId}
        aria-hidden
        tabIndex={-1}
        className="pointer-events-none absolute h-0 w-0 opacity-0"
        value={current}
        onChange={(e) => {
          const next = e.target.value;
          if (!next || next === current) return;
          onCommit(next);
        }}
      />
    </div>
  );
}
