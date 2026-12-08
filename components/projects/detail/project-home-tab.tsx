"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, CircleDashed, FileText, Hammer, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { SectionCard } from "@/components/shared/section-card";
import { MilestoneLifecycleBadges } from "@/components/shared/milestone-badge";
import { ProjectScopeProgress } from "@/components/shared/project-scope-progress";
import {
  allMilestonesDone,
  countMilestonesDone,
  getMilestoneLifecycle,
} from "@/lib/milestone-completion";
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

  if (project.status === "completed") {
    return {
      title: "Project completed",
      detail:
        "All milestones are done. If the client sends a new file or wants more pages, open Client agreement and start the next scope — the project will reopen.",
      href: `/projects/${project.id}?tab=agreement`,
      cta: "Start next agreement",
    };
  }

  if (milestones.length === 0) {
    return {
      title: "Break the approved work into milestones",
      detail:
        "Client agreement is the contract. Next, create milestones so the team can execute.",
      href: `/projects/${project.id}?tab=work&view=plan`,
      cta: "Open Work plan",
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
  const next = buildNextStep({ project, milestones, tasks });
  const parents = tasks.filter((t) => !t.parentId);
  const done = parents.filter((t) => t.status === "done").length;
  const milestonesDone = countMilestonesDone(milestones);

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

      {project.status === "completed" ? (
        <SectionCard
          title="Delivery lifecycle completed"
          description="This project walked a full professional cycle across two client agreements. Use it as the reference for any new project."
        >
          <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ["Planning & Feasibility", "Goals, timeline, budget, feasibility"],
              ["Requirements Analysis", "Functional & non-functional needs"],
              ["Design", "Architecture, UI direction, components"],
              ["Development", "Build against approved design"],
              ["Testing", "Functional, responsive, regression"],
              ["Deployment", "Staging → production release"],
              ["Maintenance", "Support + approved scope additions"],
            ].map(([title, body], i) => (
              <li
                key={title}
                className="rounded-md border border-emerald-500/20 bg-emerald-500/5 px-3 py-2.5"
              >
                <p className="text-[11px] font-medium uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                  Phase {i + 1} · DONE
                </p>
                <p className="mt-1 text-sm font-medium">{title}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{body}</p>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-xs text-muted-foreground">
            Open <span className="text-foreground">Work → Full story</span> for
            scopes, sprints, developers, and client sign-offs. Open{" "}
            <span className="text-foreground">Client agreement</span> for v1 + v2
            packages.
          </p>
        </SectionCard>
      ) : (
        <SectionCard
          title="How delivery cycles work"
          description="Each client agreement runs this loop. New pages / new file = new agreement + new milestones."
        >
          <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <HowStep
              n={1}
              title="Client agrees"
              body="Proposal approved."
              href={`/projects/${project.id}?tab=agreement`}
            />
            <HowStep
              n={2}
              title="Work"
              body="Milestones → sprints → tasks."
              href={`/projects/${project.id}?tab=work`}
            />
            <HowStep
              n={3}
              title="Client accepts"
              body="Deliverable approved."
              href={`/projects/${project.id}?tab=more&view=approvals`}
            />
            <HowStep
              n={4}
              title="Payment"
              body="Milestone shows Paid / DONE."
              href={`/projects/${project.id}?tab=money`}
            />
            <HowStep
              n={5}
              title="Next or complete"
              body="New scope → new milestones. All done → Project completed."
              href={`/projects/${project.id}?tab=agreement`}
            />
          </ol>
        </SectionCard>
      )}

      <SectionCard
        title="Milestones"
        description="DONE = work delivered + payment cleared. Completed ones stay visible when a new scope starts."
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
          {milestones.slice(0, 8).map((m) => {
            const life = getMilestoneLifecycle(m);
            return (
              <li
                key={m.id}
                className={
                  life.done
                    ? "flex flex-col gap-2 bg-emerald-500/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    : "flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                }
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">{m.title}</p>
                  <p className="text-xs text-muted-foreground">
                    Due {formatShortDate(m.dueDate)} · {m.progress}%
                    {m.clientPrice != null
                      ? ` · ${formatCurrency(m.clientPrice, m.currency || project.currency)}`
                      : ""}
                  </p>
                </div>
                <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto sm:justify-end">
                  {!life.done ? (
                    <Progress
                      value={m.progress}
                      className="h-1.5 flex-1 sm:w-28"
                    />
                  ) : null}
                  <MilestoneLifecycleBadges milestone={m} />
                </div>
              </li>
            );
          })}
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
