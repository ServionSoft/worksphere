"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, CircleDashed, Route } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { SectionCard } from "@/components/shared/section-card";
import { MilestoneLifecycleBadges } from "@/components/shared/milestone-badge";
import {
  countMilestonesDone,
  getMilestoneLifecycle,
} from "@/lib/milestone-completion";
import { formatCurrency, formatShortDate } from "@/lib/format";
import type { Milestone, Project } from "@/lib/types";

function orderedPhases(milestones: Milestone[]) {
  return [...milestones].sort(
    (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
  );
}

function findCurrentPhase(milestones: Milestone[]) {
  const ordered = orderedPhases(milestones);
  return (
    ordered.find((m) => {
      const life = getMilestoneLifecycle(m);
      return !life.done && (m.status === "in_progress" || m.progress > 0);
    }) ??
    ordered.find((m) => !getMilestoneLifecycle(m).done) ??
    null
  );
}

export function ProjectLifecycleTab({
  project,
  milestones,
}: {
  project: Project;
  milestones: Milestone[];
}) {
  const phases = orderedPhases(milestones);
  const current = findCurrentPhase(milestones);
  const doneCount = countMilestonesDone(milestones);
  const completed = project.status === "completed";

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-md border border-border bg-muted/20 px-3.5 py-3">
        <p className="text-sm font-medium">Lifecycle</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Client agreement approve hone ke baad yahan SDLC phases dikhte hain —
          Planning, Design, Development, Testing… Har phase = ek milestone.
          Work tab pe execution; yahan sirf “ab kahan hain” clear rehta hai.
        </p>
      </div>

      <SectionCard
        title={
          completed
            ? "Project lifecycle completed"
            : current
              ? "Current phase"
              : "Waiting for phases"
        }
        description={
          completed
            ? "Saari phases DONE. Naya scope Client agreement se start hoga."
            : current
              ? "Yeh phase ab live hai. Detail / tasks Work → Milestones ya Sprints pe."
              : "Pehle Client agreement approve karo — phir phases yahan aa jayengi."
        }
        action={
          current || completed ? (
            <Button
              size="sm"
              render={
                <Link
                  href={`/projects/${project.id}?tab=work&view=milestones`}
                />
              }
              nativeButton={false}
            >
              Open Milestones
              <ArrowRight data-icon="inline-end" />
            </Button>
          ) : (
            <Button
              size="sm"
              render={<Link href={`/projects/${project.id}?tab=agreement`} />}
              nativeButton={false}
            >
              Client agreement
              <ArrowRight data-icon="inline-end" />
            </Button>
          )
        }
      >
        {current && !completed ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Now
                </p>
                <p className="mt-1 text-lg font-semibold">{current.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {current.description ||
                    "Is phase ke tasks finish → client accept → payment → DONE."}
                </p>
              </div>
              <MilestoneLifecycleBadges milestone={current} />
            </div>
            <Progress value={current.progress} className="h-2" />
            <p className="text-xs text-muted-foreground">
              {current.progress}% · Due {formatShortDate(current.dueDate)}
              {current.clientPrice != null
                ? ` · ${formatCurrency(current.clientPrice, current.currency || project.currency)}`
                : ""}
            </p>
          </div>
        ) : completed ? (
          <div className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="size-4 shrink-0" />
            {doneCount}/{phases.length || doneCount} phases closed · project{" "}
            {project.progress}% delivered
          </div>
        ) : (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <CircleDashed className="size-4 shrink-0" />
            Abhi koi phase list nahi — agreement approve / milestones generate
            karo.
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="SDLC phases"
        description={`${doneCount}/${phases.length || 0} done · har card pe DONE / NOW / NEXT`}
      >
        {phases.length === 0 ? (
          <div className="flex flex-col items-start gap-3 py-2">
            <p className="text-sm text-muted-foreground">
              Phases Client agreement se aati hain. Approve ke baad Planning →
              Design → Development yahan line mein dikhengi.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                render={<Link href={`/projects/${project.id}?tab=agreement`} />}
                nativeButton={false}
              >
                Client agreement
              </Button>
              <Button
                size="sm"
                variant="outline"
                render={
                  <Link
                    href={`/projects/${project.id}?tab=work&view=milestones`}
                  />
                }
                nativeButton={false}
              >
                Create milestones
              </Button>
            </div>
          </div>
        ) : (
          <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {phases.map((m, i) => {
              const life = getMilestoneLifecycle(m);
              const isCurrent = !completed && current?.id === m.id;
              const tone = life.done
                ? "border-emerald-500/20 bg-emerald-500/5"
                : isCurrent
                  ? "border-foreground/25 bg-foreground/[0.04] ring-1 ring-foreground/15"
                  : "border-border bg-muted/15";
              return (
                <li key={m.id}>
                  <Link
                    href={`/projects/${project.id}?tab=work&view=milestones`}
                    className={`block rounded-md border px-3 py-2.5 transition-colors hover:bg-muted/40 ${tone}`}
                  >
                    <p
                      className={`text-[11px] font-medium uppercase tracking-wide ${
                        life.done
                          ? "text-emerald-700 dark:text-emerald-400"
                          : isCurrent
                            ? "text-foreground"
                            : "text-muted-foreground"
                      }`}
                    >
                      Phase {i + 1}
                      {life.done
                        ? " · DONE"
                        : isCurrent
                          ? " · NOW"
                          : " · NEXT"}
                    </p>
                    <p className="mt-1 text-sm font-medium">{m.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                      {life.done
                        ? "Completed"
                        : isCurrent
                          ? `${m.progress}% in progress`
                          : m.description || "Waiting for earlier phases"}
                    </p>
                    {!life.done && isCurrent ? (
                      <Progress value={m.progress} className="mt-2 h-1.5" />
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </SectionCard>

      <SectionCard
        title="Where to go next"
        description="Lifecycle = map. Execution Work pe. Story = full trail."
      >
        <div className="grid gap-2 sm:grid-cols-3">
          <Jump
            href={`/projects/${project.id}?tab=work&view=milestones`}
            title="Milestones"
            body="Price, publish, DONE badges"
          />
          <Jump
            href={`/projects/${project.id}?tab=work&view=sprints`}
            title="Sprints"
            body="Phase ko sprint + tasks mein todo"
          />
          <Jump
            href={`/projects/${project.id}?tab=work&view=story`}
            title="Full story"
            body="Agreement → phase → people → accept"
          />
        </div>
      </SectionCard>

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Route className="size-3.5 shrink-0" />
        Naya client file / naye pages = naya Client agreement → nayi phases is
        hi Lifecycle tab pe.
      </p>
    </div>
  );
}

function Jump({
  href,
  title,
  body,
}: {
  href: string;
  title: string;
  body: string;
}) {
  return (
    <Link
      href={href}
      className="rounded-md border border-border bg-card px-3 py-3 transition-colors hover:bg-muted/40"
    >
      <p className="text-sm font-medium">{title}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{body}</p>
    </Link>
  );
}
