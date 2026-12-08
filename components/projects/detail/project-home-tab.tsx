"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, FileText, Hammer, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/shared/section-card";
import { ProjectScopeProgress } from "@/components/shared/project-scope-progress";
import { PhaseMiniTimeline } from "@/components/projects/detail/phase-mini-timeline";
import { countMilestonesDone } from "@/lib/milestone-completion";
import {
  buildProjectNextStep,
  findCurrentPhase,
} from "@/lib/project-next-step";
import { listApiProjectLegalDocuments } from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import { formatCurrency } from "@/lib/format";
import type { Milestone, Project, Task } from "@/lib/types";
import { useWorkspaceStore } from "@/lib/workspace-store";
import { cn } from "@/lib/utils";

const toneBorder: Record<
  ReturnType<typeof buildProjectNextStep>["tone"],
  string
> = {
  neutral: "border-l-slate-300",
  sky: "border-l-sky-500",
  amber: "border-l-amber-500",
  emerald: "border-l-emerald-500",
  red: "border-l-red-500",
};

const toneBg: Record<ReturnType<typeof buildProjectNextStep>["tone"], string> = {
  neutral: "bg-muted/20",
  sky: "bg-sky-500/[0.05]",
  amber: "bg-amber-500/[0.06]",
  emerald: "bg-emerald-500/[0.05]",
  red: "bg-red-500/[0.05]",
};

export function ProjectHomeTab({
  project,
  tasks,
  milestones,
  onGo,
  onOpenMilestone,
}: {
  project: Project;
  tasks: Task[];
  milestones: Milestone[];
  onGo?: (tab: string, view?: string) => void;
  onOpenMilestone?: (milestoneId: string) => void;
}) {
  const { workspaceId } = useWorkspaceStore();
  const [ndaPending, setNdaPending] = useState(false);

  useEffect(() => {
    if (!isApiDataSource() || !workspaceId) {
      setNdaPending(false);
      return;
    }
    let cancelled = false;
    void listApiProjectLegalDocuments(workspaceId, project.id)
      .then((rows) => {
        if (cancelled) return;
        setNdaPending(rows.some((d) => d.status === "pending_client"));
      })
      .catch(() => {
        if (!cancelled) setNdaPending(false);
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, project.id]);

  const next = buildProjectNextStep({ project, milestones, tasks, ndaPending });
  const parents = tasks.filter((t) => !t.parentId);
  const done = parents.filter((t) => t.status === "done").length;
  const milestonesDone = countMilestonesDone(milestones);
  const currentPhase = findCurrentPhase(milestones);

  return (
    <div className="flex flex-col gap-4">
      <div
        className={cn(
          "rounded-md border border-border border-l-4 px-4 py-3",
          toneBorder[next.tone],
          toneBg[next.tone]
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Next
            </p>
            <p className="mt-0.5 text-base font-semibold">{next.title}</p>
            <p className="mt-0.5 text-sm text-muted-foreground">{next.detail}</p>
          </div>
          <Button
            size="sm"
            render={<Link href={next.href} />}
            nativeButton={false}
            onClick={() => {
              const url = new URL(next.href, "http://local");
              const tab = url.searchParams.get("tab");
              const view = url.searchParams.get("view") ?? undefined;
              if (tab && onGo) onGo(tab, view);
            }}
          >
            {next.cta}
            <ArrowRight data-icon="inline-end" />
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat
          icon={CheckCircle2}
          label="Delivery"
          value={`${project.progress}%`}
          hint={`${done}/${parents.length || 0} tasks`}
        />
        <Stat
          icon={Hammer}
          label="Phases"
          value={`${milestonesDone}/${milestones.length || 0}`}
          hint={currentPhase ? `Now · ${currentPhase.title}` : "Planned"}
        />
        <Stat
          icon={FileText}
          label="Budget"
          value={formatCurrency(project.budget, project.currency, true)}
          hint={`Spent ${formatCurrency(project.spent, project.currency, true)}`}
        />
      </div>

      <SectionCard
        title="Timeline"
        action={
          <Button
            size="sm"
            variant="outline"
            render={<Link href={`/projects/${project.id}?tab=lifecycle`} />}
            nativeButton={false}
            onClick={() => onGo?.("lifecycle")}
          >
            Lifecycle
          </Button>
        }
      >
        <PhaseMiniTimeline
          projectId={project.id}
          milestones={milestones}
          currentId={currentPhase?.id}
          onSelect={(id) => {
            if (onOpenMilestone) onOpenMilestone(id);
            else onGo?.("lifecycle");
          }}
          compact
        />
      </SectionCard>

      <ProjectScopeProgress
        projectId={project.id}
        deliveryProgress={project.progress}
        milestones={milestones}
        variant="panel"
        scopesHref={`/projects/${project.id}?tab=agreement`}
      />
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Users;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-md border border-border bg-card px-3.5 py-3">
      <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-muted-foreground">
        <Icon className="size-3.5" />
        {label}
      </div>
      <p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>
      <p className="truncate text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}
