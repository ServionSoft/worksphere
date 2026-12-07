"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { SectionCard } from "@/components/shared/section-card";
import {
  listApiScopeVersions,
  type ScopeVersion,
} from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import { formatCurrency, formatShortDate } from "@/lib/format";
import {
  scopeStatusLabel,
  summarizeProjectScopeProgress,
} from "@/lib/project-scope-progress";
import type { Milestone } from "@/lib/types";
import { useWorkspaceStore } from "@/lib/workspace-store";
import { cn } from "@/lib/utils";

type Variant = "header" | "panel";

interface ProjectScopeProgressProps {
  projectId: string;
  deliveryProgress: number;
  milestones: Milestone[];
  variant?: Variant;
  forClient?: boolean;
  className?: string;
  /** Deep-link for “view proposal / scopes” */
  scopesHref?: string;
}

export function ProjectScopeProgress({
  projectId,
  deliveryProgress,
  milestones,
  variant = "panel",
  forClient = false,
  className,
  scopesHref,
}: ProjectScopeProgressProps) {
  const { workspaceId } = useWorkspaceStore();
  const apiMode = isApiDataSource();
  const [versions, setVersions] = useState<ScopeVersion[]>([]);
  const [loading, setLoading] = useState(apiMode);

  useEffect(() => {
    if (!apiMode || !workspaceId) {
      setVersions([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void listApiScopeVersions(workspaceId, projectId)
      .then((rows) => {
        if (!cancelled) setVersions(rows);
      })
      .catch(() => {
        if (!cancelled) setVersions([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [apiMode, workspaceId, projectId]);

  const summary = useMemo(
    () =>
      summarizeProjectScopeProgress({
        versions,
        milestones,
        deliveryProgress,
        forClient,
      }),
    [versions, milestones, deliveryProgress, forClient]
  );

  if (variant === "header") {
    return (
      <div className={cn("flex flex-col gap-3", className)}>
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
            <span className="text-muted-foreground">Delivery progress</span>
            <span className="font-medium tabular-nums">
              {summary.deliveryProgress}%
            </span>
          </div>
          <Progress value={summary.deliveryProgress} />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">
            {loading ? "Loading scopes…" : summary.headline}
          </span>
          {!loading && summary.packageTotal > 0 ? (
            <span className="tabular-nums">
              Agreements {summary.approvedCount}/{summary.packageTotal} ·
              Milestones {summary.milestonesCompleted}/
              {summary.milestonesTotal || 0}
            </span>
          ) : null}
          {scopesHref ? (
            <Link
              href={scopesHref}
              className="font-medium text-foreground underline-offset-2 hover:underline"
            >
              {forClient ? "View proposals" : "Client agreement"}
            </Link>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <SectionCard
      title="Progress at a glance"
      description="How much delivery is done, and which client agreements are finished vs still open."
      className={className}
    >
      <div className="flex flex-col gap-4">
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Delivery progress</span>
            <span className="font-medium tabular-nums">
              {summary.deliveryProgress}%
            </span>
          </div>
          <Progress value={summary.deliveryProgress} />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              Client agreements completed
            </span>
            <span className="font-medium tabular-nums">
              {summary.approvedCount}/{summary.packageTotal || 0}
              {summary.packageTotal > 0 ? ` · ${summary.scopePackagePct}%` : ""}
            </span>
          </div>
          <Progress value={summary.scopePackagePct} />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Milestones completed</span>
            <span className="font-medium tabular-nums">
              {summary.milestonesCompleted}/{summary.milestonesTotal || 0}
              {summary.milestonesTotal > 0 ? ` · ${summary.milestonePct}%` : ""}
            </span>
          </div>
          <Progress value={summary.milestonePct} />
        </div>

        <div className="rounded-lg border border-border bg-muted/30 px-3 py-3">
          <p className="text-sm font-medium">{summary.headline}</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {loading ? "Syncing scope history…" : summary.detail}
          </p>
        </div>

        <ul className="divide-y divide-border rounded-lg border border-border">
          {summary.versions.length === 0 && !loading ? (
            <li className="px-3 py-4 text-center text-xs text-muted-foreground">
              No scope packages yet.
            </li>
          ) : null}
          {summary.versions.map((v) => {
            const done = v.status === "approved";
            const live = [
              "pending_client_review",
              "changes_requested",
              "revised_resent",
              "draft",
            ].includes(v.status);
            return (
              <li
                key={v.id}
                className="flex flex-col gap-1.5 px-3 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    v{v.versionNumber} · {v.title || "Proposal"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {v.milestones?.length || 0} milestones ·{" "}
                    {formatCurrency(v.totalClientPrice, v.currency)}
                    {v.sentAt
                      ? ` · sent ${formatShortDate(v.sentAt.slice(0, 10))}`
                      : ""}
                  </p>
                </div>
                <Badge
                  variant={done ? "secondary" : live ? "outline" : "secondary"}
                  className={cn(
                    "w-fit shrink-0",
                    done && "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  )}
                >
                  {scopeStatusLabel(v.status, forClient)}
                </Badge>
              </li>
            );
          })}
        </ul>

        {scopesHref ? (
          <Link
            href={scopesHref}
            className="text-sm font-medium text-foreground underline-offset-2 hover:underline"
          >
            {forClient ? "Open proposals inbox →" : "Manage proposals →"}
          </Link>
        ) : null}
      </div>
    </SectionCard>
  );
}
