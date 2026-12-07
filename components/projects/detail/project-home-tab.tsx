"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, CircleDashed, FileText, Hammer, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { SectionCard } from "@/components/shared/section-card";
import { MilestoneStatusBadge } from "@/components/shared/milestone-badge";
import { ProjectScopeProgress } from "@/components/shared/project-scope-progress";
import { formatCurrency, formatShortDate } from "@/lib/format";
import type { Milestone, Project, Task } from "@/lib/types";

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
}): NextStep {
  const { project, milestones, tasks } = input;
  const parents = tasks.filter((t) => !t.parentId);
  const openApprovals = parents.filter(
    (t) =>
      t.requiresClientApproval &&
      (t.clientApprovalStatus === "pending" || t.authorizedForClient)
  ).length;

  if (milestones.length === 0) {
    return {
      title: "Break the approved work into milestones",
      detail:
        "Client agreement is the contract. Next, create milestones so the team can execute.",
      href: `/projects/${project.id}?tab=work&view=plan`,
      cta: "Open Work plan",
    };
  }

  const active = milestones.find((m) => m.status === "in_progress");
  if (active) {
    return {
      title: `Keep moving: ${active.title}`,
      detail: `This milestone is ${active.progress}% done. Assign people and finish the open tasks.`,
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

  if (project.progress >= 100) {
    return {
      title: "Project delivery looks complete",
      detail: "Confirm final client sign-off and close the project when ready.",
      href: `/projects/${project.id}?tab=agreement`,
      cta: "Review agreement",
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
  const next = buildNextStep({ project, milestones, tasks });
  const parents = tasks.filter((t) => !t.parentId);
  const done = parents.filter((t) => t.status === "done").length;
  const milestonesDone = milestones.filter(
    (m) => m.status === "completed" || m.progress >= 100
  ).length;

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
        title="How this project works"
        description="Remember these 4 steps — everything else is detail."
      >
        <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <HowStep
            n={1}
            title="Client agreement"
            body="Send proposal. Client approves or asks changes."
            href={`/projects/${project.id}?tab=agreement`}
          />
          <HowStep
            n={2}
            title="Work plan"
            body="Break approved scope into milestones, sprints, tasks."
            href={`/projects/${project.id}?tab=work`}
          />
          <HowStep
            n={3}
            title="Team"
            body="Assign developers and track who owns what."
            href={`/projects/${project.id}?tab=team`}
          />
          <HowStep
            n={4}
            title="Approvals"
            body="Client signs off deliverables until the project is done."
            href={`/projects/${project.id}?tab=more&view=approvals`}
          />
        </ol>
      </SectionCard>

      <SectionCard
        title="Milestones at a glance"
        description="What the team is delivering"
        bodyClassName="p-0"
        action={
          <Button
            size="sm"
            variant="outline"
            render={<Link href={`/projects/${project.id}?tab=work`} />}
            nativeButton={false}
          >
            Open Work
          </Button>
        }
      >
        <ul className="divide-y divide-border">
          {milestones.slice(0, 5).map((m) => (
            <li
              key={m.id}
              className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium">{m.title}</p>
                <p className="text-xs text-muted-foreground">
                  Due {formatShortDate(m.dueDate)} · {m.progress}%
                </p>
              </div>
              <div className="flex w-full items-center gap-3 sm:w-auto">
                <Progress value={m.progress} className="h-1.5 flex-1 sm:w-28" />
                <MilestoneStatusBadge status={m.status} />
              </div>
            </li>
          ))}
          {milestones.length === 0 ? (
            <li className="flex items-center gap-2 px-4 py-8 text-sm text-muted-foreground">
              <CircleDashed className="size-4" />
              No milestones yet — start from Work after the client agrees.
            </li>
          ) : null}
        </ul>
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

function HowStep({
  n,
  title,
  body,
  href,
}: {
  n: number;
  title: string;
  body: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="rounded-md border border-border bg-muted/20 px-3 py-3 transition-colors hover:bg-muted/40"
    >
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        Step {n}
      </p>
      <p className="mt-1 text-sm font-medium">{title}</p>
      <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{body}</p>
    </Link>
  );
}
