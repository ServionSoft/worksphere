import {
  allMilestonesDone,
  getMilestoneLifecycle,
} from "@/lib/milestone-completion";
import type { Milestone, Project, Task } from "@/lib/types";

export type ProjectNextStep = {
  title: string;
  detail: string;
  href: string;
  cta: string;
  tone: "neutral" | "sky" | "amber" | "emerald" | "red";
};

export function buildProjectNextStep(input: {
  project: Project;
  milestones: Milestone[];
  tasks: Task[];
  ndaPending: boolean;
}): ProjectNextStep {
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
      detail: "Start a new client agreement for the next scope.",
      href: `/projects/${project.id}?tab=agreement`,
      cta: "Next agreement",
      tone: "emerald",
    };
  }

  if (ndaPending) {
    return {
      title: "NDA pending signature",
      detail: "Client must sign before production-ready onboarding.",
      href: `/projects/${project.id}?tab=agreement`,
      cta: "Open agreement",
      tone: "amber",
    };
  }

  if (milestones.length === 0) {
    return {
      title: "Create milestones",
      detail: "Break approved scope into Planning → Design → Development.",
      href: `/projects/${project.id}?tab=work&view=milestones`,
      cta: "Milestones",
      tone: "sky",
    };
  }

  const awaitingPay = milestones.find(
    (m) => getMilestoneLifecycle(m).label === "Awaiting payment"
  );
  if (awaitingPay) {
    return {
      title: `Payment: ${awaitingPay.title}`,
      detail: "Delivered — collect payment to mark DONE.",
      href: `/projects/${project.id}?tab=money`,
      cta: "Money",
      tone: "amber",
    };
  }

  const active = milestones.find(
    (m) => !getMilestoneLifecycle(m).done && m.status !== "upcoming"
  );
  if (active) {
    return {
      title: active.title,
      detail: `${active.progress}% · finish tasks → approve → pay`,
      href: `/projects/${project.id}?tab=work&view=timeline`,
      cta: "Timeline",
      tone: "sky",
    };
  }

  if (openApprovals > 0) {
    return {
      title: "Client review waiting",
      detail: `${openApprovals} item(s) need approval.`,
      href: `/projects/${project.id}?tab=more&view=approvals`,
      cta: "Approvals",
      tone: "amber",
    };
  }

  if (allMilestonesDone(milestones)) {
    return {
      title: "All phases DONE",
      detail: "Send a new agreement if the client wants more work.",
      href: `/projects/${project.id}?tab=agreement`,
      cta: "Agreement",
      tone: "emerald",
    };
  }

  return {
    title: "Client agreement",
    detail: "Send or review the proposal with the client.",
    href: `/projects/${project.id}?tab=agreement`,
    cta: "Agreement",
    tone: "neutral",
  };
}

export function findCurrentPhase(milestones: Milestone[]): Milestone | null {
  const ordered = [...milestones].sort(
    (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
  );
  return (
    ordered.find((m) => {
      const life = getMilestoneLifecycle(m);
      return !life.done && (m.status === "in_progress" || m.progress > 0);
    }) ??
    ordered.find((m) => !getMilestoneLifecycle(m).done) ??
    null
  );
}
