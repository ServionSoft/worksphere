"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Circle,
  GitBranch,
  Loader2,
  Package,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { SectionCard } from "@/components/shared/section-card";
import { MilestoneStatusBadge } from "@/components/shared/milestone-badge";
import {
  fetchApiWorkPackages,
  listApiProjectSprints,
  listApiScopeVersions,
  type ScopeVersion,
  type Sprint,
} from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import { formatCurrency, formatDate, formatShortDate } from "@/lib/format";
import {
  composeProjectStory,
  type StoryMilestoneNode,
  type StoryScopeNode,
} from "@/lib/project-story";
import type { Milestone, Project, Task } from "@/lib/types";
import type { MarketplaceWorkPackage } from "@/lib/work-package-types";
import { useWorkspaceStore } from "@/lib/workspace-store";
import { cn } from "@/lib/utils";

function scopeBadge(status: ScopeVersion["status"]) {
  switch (status) {
    case "approved":
      return "Completed scope";
    case "pending_client_review":
    case "revised_resent":
      return "Awaiting client";
    case "changes_requested":
      return "Changes requested";
    case "superseded":
      return "Superseded";
    case "draft":
      return "Draft";
    default:
      return status;
  }
}

function MilestoneStoryCard({
  node,
  projectId,
}: {
  node: StoryMilestoneNode;
  projectId: string;
}) {
  const m = node.milestone;
  return (
    <div className="rounded-md border border-border bg-background/60 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium">{m.title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Due {formatShortDate(m.dueDate)}
            {m.clientPrice != null
              ? ` · ${formatCurrency(m.clientPrice, m.currency || "USD")}`
              : ""}
            {node.matchedFromSnapshot ? " · from approved scope" : " · plan milestone"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs tabular-nums text-muted-foreground">
            {m.progress}%
          </span>
          <MilestoneStatusBadge status={m.status} />
        </div>
      </div>

      <div className="mt-2">
        <Progress value={m.progress} />
      </div>

      {m.deliveryApprovedAt ? (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="size-3.5" />
          Client delivery approved {formatDate(m.deliveryApprovedAt.slice(0, 10))}
        </p>
      ) : null}

      {node.developers.length > 0 ? (
        <div className="mt-3">
          <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            <Users className="size-3" />
            Developers
          </p>
          <div className="flex flex-wrap gap-1.5">
            {node.developers.map((d) => (
              <Badge key={`${d.via}-${d.id}`} variant="secondary" className="font-normal">
                {d.name}
                <span className="ml-1 text-[10px] text-muted-foreground">
                  {d.via === "assignment"
                    ? "marketplace"
                    : d.via === "work_package"
                      ? "package"
                      : "task"}
                </span>
              </Badge>
            ))}
          </div>
        </div>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground">No developers assigned yet.</p>
      )}

      {node.sprints.length > 0 ? (
        <div className="mt-3 space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Sprints
          </p>
          {node.sprints.map((sp) => {
            const sprintTasks = node.tasks.filter((t) => t.sprintId === sp.id);
            return (
              <div
                key={sp.id}
                className="rounded border border-border/80 bg-muted/20 px-2.5 py-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium">
                    Sprint {sp.sprintNumber}: {sp.name}
                  </p>
                  <Badge variant="outline" className="capitalize">
                    {sp.status}
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {sp.startDate ? formatShortDate(sp.startDate) : "—"} →{" "}
                  {sp.endDate ? formatShortDate(sp.endDate) : "—"} ·{" "}
                  {sp.doneTaskCount}/{sp.taskCount} tasks · {sp.progress}%
                </p>
                {sprintTasks.length > 0 ? (
                  <ul className="mt-2 space-y-1 border-t border-border/60 pt-2">
                    {sprintTasks.map((t) => (
                      <li
                        key={t.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <span className="min-w-0 truncate">{t.title}</span>
                        <span className="shrink-0 text-muted-foreground">
                          {t.assigneeName || "Unassigned"} · {t.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground">
          No sprints under this milestone yet.{" "}
          <Link
            href={`/projects/${projectId}?tab=production-plan`}
            className="font-medium text-foreground underline-offset-2 hover:underline"
          >
            Open production plan
          </Link>
        </p>
      )}

      {node.tasks.filter((t) => !t.sprintId).length > 0 ? (
        <div className="mt-3">
          <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Tasks outside sprints
          </p>
          <ul className="space-y-1">
            {node.tasks
              .filter((t) => !t.sprintId)
              .map((t) => (
                <li
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <span className="truncate">{t.title}</span>
                  <span className="text-muted-foreground">
                    {t.assigneeName || "Unassigned"} · {t.status}
                  </span>
                </li>
              ))}
          </ul>
        </div>
      ) : null}

      {node.submissions.length > 0 ? (
        <div className="mt-3">
          <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Client / deliverable approvals
          </p>
          <ul className="space-y-1.5">
            {node.submissions.map((s) => (
              <li
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-border/70 px-2 py-1.5 text-xs"
              >
                <span className="min-w-0 truncate font-medium">{s.title}</span>
                <span className="shrink-0 text-muted-foreground">
                  {s.requiresClientApproval || s.authorizedForClient
                    ? `Client: ${s.clientApprovalStatus}`
                    : `Internal: ${s.status}`}
                  {s.clientReviewedAt
                    ? ` · ${formatShortDate(s.clientReviewedAt.slice(0, 10))}`
                    : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {node.workPackages.length > 0 ? (
        <div className="mt-3">
          <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            <Package className="size-3" />
            Work packages
          </p>
          <ul className="space-y-1">
            {node.workPackages.map((wp) => (
              <li key={wp.id} className="flex justify-between gap-2 text-xs">
                <span className="truncate">{wp.title}</span>
                <span className="shrink-0 capitalize text-muted-foreground">
                  {wp.status}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function ScopeStoryBlock({
  node,
  projectId,
}: {
  node: StoryScopeNode;
  projectId: string;
}) {
  const v = node.version;
  const approved = v.status === "approved";
  return (
    <SectionCard
      title={`Scope v${v.versionNumber} · ${v.title || "Proposal"}`}
      description={[
        v.sentAt ? `Sent ${formatDate(v.sentAt.slice(0, 10))}` : "Not sent yet",
        v.approval?.decidedAt
          ? `Approved ${formatDate(v.approval.decidedAt.slice(0, 10))}`
          : null,
        formatCurrency(v.totalClientPrice, v.currency),
      ]
        .filter(Boolean)
        .join(" · ")}
      action={
        <Badge
          variant={approved ? "secondary" : "outline"}
          className={cn(
            approved && "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
          )}
        >
          {scopeBadge(v.status)}
        </Badge>
      }
    >
      <div className="space-y-4">
        {v.objectives ? (
          <p className="text-sm leading-6 text-muted-foreground">{v.objectives}</p>
        ) : null}

        {node.snapshotMilestones.length > 0 ? (
          <div>
            <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Proposed milestone package
            </p>
            <ul className="grid gap-1.5 sm:grid-cols-2">
              {node.snapshotMilestones.map((sm, i) => (
                <li
                  key={`${v.id}-snap-${i}`}
                  className="rounded border border-dashed border-border px-2.5 py-2 text-xs"
                >
                  <span className="font-medium text-foreground">{sm.title}</span>
                  <span className="mt-0.5 block text-muted-foreground">
                    {formatCurrency(sm.clientPrice, sm.currency || v.currency)}
                    {sm.estimatedDays != null ? ` · ${sm.estimatedDays}d` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {node.milestones.length > 0 ? (
          <div className="space-y-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Execution under this scope
            </p>
            {node.milestones.map((m) => (
              <MilestoneStoryCard key={m.milestone.id} node={m} projectId={projectId} />
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            No live milestones linked to this package yet
            {v.status === "approved"
              ? " — produce the plan after onboarding."
              : " — waiting for client approval."}
          </p>
        )}
      </div>
    </SectionCard>
  );
}

export function ProjectStoryTab({
  project,
  milestones,
  tasks,
}: {
  project: Project;
  milestones: Milestone[];
  tasks: Task[];
}) {
  const {
    workspaceId,
    assignments,
    workSubmissions,
  } = useWorkspaceStore();
  const apiMode = isApiDataSource();
  const [versions, setVersions] = useState<ScopeVersion[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [workPackages, setWorkPackages] = useState<MarketplaceWorkPackage[]>(
    []
  );
  const [loading, setLoading] = useState(apiMode);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!apiMode || !workspaceId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    void Promise.all([
      listApiScopeVersions(workspaceId, project.id),
      listApiProjectSprints(workspaceId, project.id).catch(() => [] as Sprint[]),
      fetchApiWorkPackages(workspaceId, { projectId: project.id }).catch(
        () => [] as MarketplaceWorkPackage[]
      ),
    ])
      .then(([vs, sps, wps]) => {
        if (cancelled) return;
        setVersions(vs);
        setSprints(sps);
        setWorkPackages(wps);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load story");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [apiMode, workspaceId, project.id]);

  const story = useMemo(
    () =>
      composeProjectStory({
        project,
        versions,
        milestones,
        sprints,
        tasks,
        assignments,
        workPackages,
        submissions: workSubmissions,
      }),
    [
      project,
      versions,
      milestones,
      sprints,
      tasks,
      assignments,
      workPackages,
      workSubmissions,
    ]
  );

  const c = story.completion;

  return (
    <div className="flex flex-col gap-4">
      <SectionCard
        title="Project story"
        description="How scopes arrived, milestones and sprints ran, who built them, and how the client signed off."
      >
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Loading scopes, sprints and packages…
          </div>
        ) : null}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Stat
            label="Delivery"
            value={`${c.deliveryProgress}%`}
            hint={c.status}
          />
          <Stat
            label="Scopes approved"
            value={`${c.scopesApproved}/${c.scopesTotal || 0}`}
          />
          <Stat
            label="Milestones done"
            value={`${c.milestonesDone}/${c.milestonesTotal || 0}`}
          />
          <Stat
            label="Sprints / client sign-off"
            value={`${c.sprintsDone}/${c.sprintsTotal || 0} · ${c.clientApprovalsDone}/${c.clientApprovalsTotal || 0}`}
          />
        </div>
      </SectionCard>

      {story.timeline.length > 0 ? (
        <SectionCard
          title="Chronology"
          description="Key moments across proposals, delivery and client approvals"
          bodyClassName="p-0"
        >
          <ol className="divide-y divide-border">
            {story.timeline.map((ev) => (
              <li key={ev.id} className="flex gap-3 px-4 py-3">
                <div className="mt-0.5">
                  {ev.kind === "scope_approved" ||
                  ev.kind === "milestone_delivery" ||
                  ev.kind === "submission_client" ||
                  ev.kind === "sprint_done" ? (
                    <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Circle className="size-4 text-muted-foreground" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{ev.title}</p>
                  {ev.detail ? (
                    <p className="mt-0.5 text-xs text-muted-foreground line-clamp-2">
                      {ev.detail}
                    </p>
                  ) : null}
                </div>
                <time className="shrink-0 text-xs tabular-nums text-muted-foreground">
                  {formatShortDate(ev.at.slice(0, 10))}
                </time>
              </li>
            ))}
          </ol>
        </SectionCard>
      ) : null}

      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <GitBranch className="size-3.5" />
        Scope packages → milestones → sprints → developers → client approval
      </div>

      {story.scopes.length === 0 && !loading ? (
        <SectionCard title="No scopes yet">
          <p className="text-sm text-muted-foreground">
            Send the first proposal to start the project story.{" "}
            <Link
              href={`/projects/${project.id}?tab=proposal`}
              className="font-medium text-foreground underline-offset-2 hover:underline"
            >
              Open proposal studio
            </Link>
          </p>
        </SectionCard>
      ) : null}

      {story.scopes.map((node) => (
        <ScopeStoryBlock
          key={node.version.id}
          node={node}
          projectId={project.id}
        />
      ))}

      {story.unscopedMilestones.length > 0 ? (
        <SectionCard
          title="Other execution milestones"
          description="Live milestones not clearly matched to a proposal snapshot"
        >
          <div className="space-y-3">
            {story.unscopedMilestones.map((m) => (
              <MilestoneStoryCard
                key={m.milestone.id}
                node={m}
                projectId={project.id}
              />
            ))}
          </div>
        </SectionCard>
      ) : null}
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-md border border-border bg-muted/20 px-3 py-2.5">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>
      {hint ? (
        <p className="mt-0.5 text-xs capitalize text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
