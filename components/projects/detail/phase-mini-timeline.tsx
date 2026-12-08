"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { MilestoneLifecycleBadges } from "@/components/shared/milestone-badge";
import { getMilestoneLifecycle } from "@/lib/milestone-completion";
import { phaseBarClass, phaseRailClass } from "@/lib/status-colors";
import type { Milestone } from "@/lib/types";
import { cn } from "@/lib/utils";

export function PhaseMiniTimeline({
  projectId,
  milestones,
  currentId,
  onSelect,
  compact,
}: {
  projectId: string;
  milestones: Milestone[];
  currentId?: string | null;
  onSelect?: (milestoneId: string) => void;
  compact?: boolean;
}) {
  const ordered = [...milestones].sort(
    (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
  );

  if (ordered.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No phases yet — approve the agreement, then create milestones.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <ul className="space-y-1.5">
        {ordered.map((m) => {
          const life = getMilestoneLifecycle(m);
          const isNow = currentId === m.id && !life.done;
          return (
            <li key={m.id}>
              <button
                type="button"
                className={cn(
                  "flex w-full items-center gap-3 rounded-md border border-transparent px-2 py-1.5 text-left transition-colors hover:bg-muted/40",
                  "border-l-4",
                  phaseRailClass[life.label],
                  isNow && "bg-sky-500/[0.06]"
                )}
                onClick={() => onSelect?.(m.id)}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-medium">{m.title}</span>
                    {!compact ? <MilestoneLifecycleBadges milestone={m} /> : null}
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn("h-full rounded-full", phaseBarClass[life.label])}
                        style={{ width: `${Math.min(100, Math.max(0, m.progress))}%` }}
                      />
                    </div>
                    <span className="w-8 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">
                      {m.progress}%
                    </span>
                  </div>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex justify-end">
        <Button
          size="xs"
          variant="ghost"
          render={<Link href={`/projects/${projectId}?tab=lifecycle`} />}
          nativeButton={false}
        >
          Full lifecycle
        </Button>
      </div>
    </div>
  );
}
