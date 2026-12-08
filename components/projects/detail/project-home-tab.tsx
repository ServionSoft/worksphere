"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, FileText, Hammer, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/shared/section-card";
import { ProjectScopeProgress } from "@/components/shared/project-scope-progress";
import {
  allMilestonesDone,
  countMilestonesDone,
  getMilestoneLifecycle,
} from "@/lib/milestone-completion";
import { listApiProjectLegalDocuments } from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import { formatCurrency } from "@/lib/format";
import type { Milestone, Project, Task } from "@/lib/types";
import { useWorkspaceStore } from "@/lib/workspace-store";

type NextStep = {
  title: string;
  detail: string;
  href: string;
  cta: string;
};

function buildNextStep(input: {
  project: Project;
  milestones: Milestone[];
  tasks: Task[];
  ndaPending: boolean;
}): NextStep {
  const { project, milestones, tasks, ndaPending } = input;
  const parents = tasks.filter((t) => !t.parentId);
  const openApprovals = parents.filter(
    (t) =>
      t.requiresClientApproval &&
      (t.clientApprovalStatus === "pending" || t.authorizedForClient)
  ).length;

  if (project.status === "completed") {
    return {
      title: "Project completed",
      detail:
        "All milestones are done. If the client sends a new file or wants more pages, open Client agreement and start the next scope — the project will reopen.",
      href: `/projects/${project.id}?tab=agreement`,
      cta: "Start next agreement",
    };
  }

  if (ndaPending) {
    return {
      title: "Client NDA pending signature",
      detail:
        "The client requested a legal NDA. Track it under Client agreement — unsigned NDA blocks production-ready onboarding.",
      href: `/projects/${project.id}?tab=agreement`,
      cta: "Open Client agreement",
    };
  }

  if (milestones.length === 0) {
    return {
      title: "Break the approved work into SDLC milestones",
      detail:
        "Client approved the agreement. Next step is Planning → Design → Development as milestones so everyone can see which phase is live.",
      href: `/projects/${project.id}?tab=work&view=milestones`,
      cta: "Open Milestones",
    };
  }

  const awaitingPay = milestones.find(
    (m) => getMilestoneLifecycle(m).label === "Awaiting payment"
  );
  if (awaitingPay) {
    return {
      title: `Payment pending: ${awaitingPay.title}`,
      detail:
        "Work is delivered. Mark funding / collect payment so this milestone can show DONE.",
      href: `/projects/${project.id}?tab=money`,
      cta: "Open Money",
    };
  }

  const active = milestones.find(
    (m) => !getMilestoneLifecycle(m).done && m.status !== "upcoming"
  );
  if (active) {
    return {
      title: `Keep moving: ${active.title}`,
      detail: `This milestone is ${active.progress}% done. Finish tasks → client approve → payment → DONE.`,
      href: `/projects/${project.id}?tab=work&view=tasks`,
      cta: "See tasks",
    };
  }

  if (openApprovals > 0) {
    return {
      title: "Client review waiting",
      detail: `${openApprovals} item(s) need client approval before you can close the loop.`,
      href: `/projects/${project.id}?tab=more&view=approvals`,
      cta: "Open approvals",
    };
  }

  if (allMilestonesDone(milestones)) {
    return {
      title: "All current milestones are DONE",
      detail:
        "If the client wants new pages or changes, send a new agreement. When every agreement and milestone is finished, the project shows Completed.",
      href: `/projects/${project.id}?tab=agreement`,
      cta: "Client agreement",
    };
  }

  return {
    title: "Check the client agreement",
    detail:
      "Send or review the proposal with the client. New scope additions also land here.",
    href: `/projects/${project.id}?tab=agreement`,
    cta: "Open client agreement",
  };
}

export function ProjectHomeTab({
  project,
  tasks,
  milestones,
  onGo,
}: {
  project: Project;
  tasks: Task[];
  milestones: Milestone[];
  onGo?: (tab: string) => void;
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

  const next = buildNextStep({ project, milestones, tasks, ndaPending });
  const parents = tasks.filter((t) => !t.parentId);
  const done = parents.filter((t) => t.status === "done").length;
  const milestonesDone = countMilestonesDone(milestones);
  const orderedMilestones = [...milestones].sort(
    (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
  );
  const currentPhase =
    orderedMilestones.find((m) => {
      const life = getMilestoneLifecycle(m);
      return !life.done && (m.status === "in_progress" || m.progress > 0);
    }) ??
    orderedMilestones.find((m) => !getMilestoneLifecycle(m).done) ??
    null;

  return (
    <div className="flex flex-col gap-4">
      <SectionCard
        title="What should we do next?"
        description="One clear next step — no hunting through menus."
        action={
          <Button
            size="sm"
            render={<Link href={next.href} />}
            nativeButton={false}
            onClick={() => {
              const tab = new URL(next.href, "http://local").searchParams.get("tab");
              if (tab && onGo) onGo(tab);
            }}
          >
            {next.cta}
            <ArrowRight data-icon="inline-end" />
          </Button>
        }
      >
        <p className="text-base font-medium">{next.title}</p>
        <p className="mt-1 text-sm text-muted-foreground">{next.detail}</p>
        {currentPhase && project.status !== "completed" ? (
          <p className="mt-3 rounded-md border border-border bg-muted/30 px-3 py-2 text-sm">
            <span className="text-muted-foreground">Current phase: </span>
            <span className="font-medium">{currentPhase.title}</span>
            <span className="text-muted-foreground">
              {" "}
              · {currentPhase.progress}% — full map on{" "}
            </span>
            <Link
              href={`/projects/${project.id}?tab=lifecycle`}
              className="font-medium text-foreground underline underline-offset-2"
            >
              Lifecycle
            </Link>
          </p>
        ) : null}
      </SectionCard>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat
          icon={CheckCircle2}
          label="Delivery"
          value={`${project.progress}%`}
          hint={`${done}/${parents.length || 0} tasks done`}
        />
        <Stat
          icon={Hammer}
          label="Milestones"
          value={`${milestonesDone}/${milestones.length || 0}`}
          hint="Completed vs planned"
        />
        <Stat
          icon={FileText}
          label="Budget"
          value={formatCurrency(project.budget, project.currency, true)}
          hint={`Spent ${formatCurrency(project.spent, project.currency, true)}`}
        />
      </div>

      <ProjectScopeProgress
        projectId={project.id}
        deliveryProgress={project.progress}
        milestones={milestones}
        variant="panel"
        scopesHref={`/projects/${project.id}?tab=agreement`}
      />

      <SectionCard
        title="SDLC map"
        description="Planning → Design → Development lives on the Lifecycle tab — Home stays focused on the next step."
        action={
          <Button
            size="sm"
            variant="outline"
            render={<Link href={`/projects/${project.id}?tab=lifecycle`} />}
            nativeButton={false}
            onClick={() => onGo?.("lifecycle")}
          >
            Open Lifecycle
            <ArrowRight data-icon="inline-end" />
          </Button>
        }
      >
        <p className="text-sm text-muted-foreground">
          {project.status === "completed"
            ? "Full lifecycle complete. Phases, sprints, and story are on Lifecycle + Work."
            : orderedMilestones.length > 0
              ? `${milestonesDone}/${orderedMilestones.length} phases done${
                  currentPhase ? ` · now: ${currentPhase.title}` : ""
                }.`
              : "After the client agreement is approved, phases appear on the Lifecycle tab."}
        </p>
      </SectionCard>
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
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

