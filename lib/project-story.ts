import type {
  ScopeMilestoneItem,
  ScopeVersion,
  Sprint,
} from "@/lib/api/workspace-api";
import { getMilestoneLifecycle } from "./milestone-completion";
import type { DeveloperAssignment, WorkSubmissionVersion } from "@/lib/portal-types";
import type { Milestone, Project, Task } from "@/lib/types";
import type { MarketplaceWorkPackage } from "@/lib/work-package-types";

export type StoryDeveloper = {
  id: string;
  name: string;
  via: "task" | "assignment" | "work_package";
};

export type StoryMilestoneNode = {
  milestone: Milestone;
  matchedFromSnapshot: boolean;
  sprints: Sprint[];
  tasks: Task[];
  developers: StoryDeveloper[];
  assignments: DeveloperAssignment[];
  workPackages: MarketplaceWorkPackage[];
  submissions: WorkSubmissionVersion[];
};

export type StoryScopeNode = {
  version: ScopeVersion;
  snapshotMilestones: ScopeMilestoneItem[];
  milestones: StoryMilestoneNode[];
};

export type ProjectStory = {
  project: Project;
  scopes: StoryScopeNode[];
  unscopedMilestones: StoryMilestoneNode[];
  timeline: Array<{
    id: string;
    at: string;
    kind:
      | "scope_sent"
      | "scope_approved"
      | "scope_changes"
      | "milestone_delivery"
      | "submission_client"
      | "sprint_done";
    title: string;
    detail?: string;
  }>;
  completion: {
    scopesApproved: number;
    scopesTotal: number;
    milestonesDone: number;
    milestonesTotal: number;
    sprintsDone: number;
    sprintsTotal: number;
    clientApprovalsDone: number;
    clientApprovalsTotal: number;
    deliveryProgress: number;
    status: string;
  };
};

function norm(value: string | null | undefined) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function softMatchMilestone(
  snapshot: ScopeMilestoneItem,
  live: Milestone[],
  used: Set<string>,
  index: number
): Milestone | null {
  const title = norm(snapshot.title);
  const byTitle = live.find(
    (m) => !used.has(m.id) && title && norm(m.title) === title
  );
  if (byTitle) return byTitle;

  const byFuzzy = live.find(
    (m) =>
      !used.has(m.id) &&
      title &&
      (norm(m.title).includes(title) || title.includes(norm(m.title)))
  );
  if (byFuzzy) return byFuzzy;

  const ordered = [...live]
    .filter((m) => !used.has(m.id))
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  return ordered[index] ?? null;
}

function developersForMilestone(input: {
  tasks: Task[];
  assignments: DeveloperAssignment[];
  workPackages: MarketplaceWorkPackage[];
}): StoryDeveloper[] {
  const map = new Map<string, StoryDeveloper>();
  for (const t of input.tasks) {
    if (!t.assigneeId || !t.assigneeName) continue;
    const key = `task:${t.assigneeId}`;
    if (!map.has(key)) {
      map.set(key, {
        id: t.assigneeId,
        name: t.assigneeName,
        via: "task",
      });
    }
  }
  for (const a of input.assignments) {
    const key = `asg:${a.developerId}`;
    if (!map.has(key)) {
      map.set(key, {
        id: a.developerId,
        name: a.developerName,
        via: "assignment",
      });
    }
  }
  for (const wp of input.workPackages) {
    if (!wp.assignmentId) continue;
    const asg = input.assignments.find((a) => a.id === wp.assignmentId);
    if (!asg) continue;
    const key = `wp:${asg.developerId}`;
    if (!map.has(key)) {
      map.set(key, {
        id: asg.developerId,
        name: asg.developerName,
        via: "work_package",
      });
    }
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function buildMilestoneNode(
  milestone: Milestone,
  matchedFromSnapshot: boolean,
  ctx: {
    sprints: Sprint[];
    tasks: Task[];
    assignments: DeveloperAssignment[];
    workPackages: MarketplaceWorkPackage[];
    submissions: WorkSubmissionVersion[];
  }
): StoryMilestoneNode {
  const sprints = ctx.sprints
    .filter((s) => s.milestoneId === milestone.id)
    .sort((a, b) => a.sprintNumber - b.sprintNumber);
  const tasks = ctx.tasks
    .filter((t) => t.milestoneId === milestone.id && !t.parentId)
    .sort((a, b) => a.order - b.order);
  const assignments = ctx.assignments.filter(
    (a) => a.milestoneId === milestone.id || a.projectId === milestone.projectId
  ).filter((a) => a.milestoneId === milestone.id);
  const workPackages = ctx.workPackages.filter(
    (w) => w.milestoneId === milestone.id
  );
  const submissions = ctx.submissions.filter((s) => {
    if (s.milestoneId === milestone.id) return true;
    if (s.taskId && tasks.some((t) => t.id === s.taskId)) return true;
    if (s.assignmentId && assignments.some((a) => a.id === s.assignmentId)) {
      return true;
    }
    return false;
  });

  return {
    milestone,
    matchedFromSnapshot,
    sprints,
    tasks,
    developers: developersForMilestone({ tasks, assignments, workPackages }),
    assignments,
    workPackages,
    submissions,
  };
}

export function composeProjectStory(input: {
  project: Project;
  versions: ScopeVersion[];
  milestones: Milestone[];
  sprints: Sprint[];
  tasks: Task[];
  assignments: DeveloperAssignment[];
  workPackages: MarketplaceWorkPackage[];
  submissions: WorkSubmissionVersion[];
}): ProjectStory {
  const {
    project,
    versions,
    milestones,
    sprints,
    tasks,
    assignments,
    workPackages,
    submissions,
  } = input;

  const projectMilestones = milestones
    .filter((m) => m.projectId === project.id)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  const projectTasks = tasks.filter((t) => t.projectId === project.id);
  const projectAssignments = assignments.filter(
    (a) => a.projectId === project.id
  );
  const projectPackages = workPackages.filter((w) => w.projectId === project.id);
  const projectSubmissions = submissions.filter(
    (s) => s.projectId === project.id
  );
  const projectSprints = sprints.filter((s) => s.projectId === project.id);

  const usedMilestoneIds = new Set<string>();
  const scopeVersions = [...versions].sort(
    (a, b) => a.versionNumber - b.versionNumber
  );

  const scopes: StoryScopeNode[] = scopeVersions.map((version) => {
    const snapshotMilestones = version.milestones || [];
    const linked: StoryMilestoneNode[] = [];
    snapshotMilestones.forEach((snap, index) => {
      const live = softMatchMilestone(
        snap,
        projectMilestones,
        usedMilestoneIds,
        index
      );
      if (!live) return;
      usedMilestoneIds.add(live.id);
      linked.push(
        buildMilestoneNode(live, true, {
          sprints: projectSprints,
          tasks: projectTasks,
          assignments: projectAssignments,
          workPackages: projectPackages,
          submissions: projectSubmissions,
        })
      );
    });
    return { version, snapshotMilestones, milestones: linked };
  });

  const unscopedMilestones = projectMilestones
    .filter((m) => !usedMilestoneIds.has(m.id))
    .map((m) =>
      buildMilestoneNode(m, false, {
        sprints: projectSprints,
        tasks: projectTasks,
        assignments: projectAssignments,
        workPackages: projectPackages,
        submissions: projectSubmissions,
      })
    );

  const timeline: ProjectStory["timeline"] = [];
  for (const v of scopeVersions) {
    if (v.sentAt) {
      timeline.push({
        id: `sent-${v.id}`,
        at: v.sentAt,
        kind: "scope_sent",
        title: `Scope v${v.versionNumber} sent to client`,
        detail: v.title,
      });
    }
    if (v.status === "changes_requested") {
      const req = v.revisionRequests?.[0];
      timeline.push({
        id: `chg-${v.id}`,
        at: req?.createdAt || v.updatedAt,
        kind: "scope_changes",
        title: `Client requested changes on v${v.versionNumber}`,
        detail: req?.comment,
      });
    }
    if (v.approval?.decidedAt) {
      timeline.push({
        id: `appr-${v.id}`,
        at: v.approval.decidedAt,
        kind: "scope_approved",
        title: `Client approved scope v${v.versionNumber}`,
        detail: v.approval.comment || v.title,
      });
    }
  }
  for (const m of projectMilestones) {
    if (m.deliveryApprovedAt) {
      timeline.push({
        id: `mdel-${m.id}`,
        at: m.deliveryApprovedAt,
        kind: "milestone_delivery",
        title: `Milestone delivery approved: ${m.title}`,
      });
    }
  }
  for (const s of projectSubmissions) {
    if (s.clientReviewedAt && s.clientApprovalStatus === "approved") {
      timeline.push({
        id: `sub-${s.id}`,
        at: s.clientReviewedAt,
        kind: "submission_client",
        title: `Client approved deliverable: ${s.title}`,
        detail: s.clientReviewerName
          ? `Reviewed by ${s.clientReviewerName}`
          : undefined,
      });
    }
  }
  for (const sp of projectSprints) {
    if (sp.status === "completed") {
      timeline.push({
        id: `spr-${sp.id}`,
        at: sp.updatedAt || sp.createdAt,
        kind: "sprint_done",
        title: `Sprint completed: ${sp.name}`,
      });
    }
  }
  timeline.sort((a, b) => a.at.localeCompare(b.at));

  const clientRelevant = projectSubmissions.filter(
    (s) => s.requiresClientApproval || s.authorizedForClient
  );
  const clientDone = clientRelevant.filter(
    (s) => s.clientApprovalStatus === "approved"
  );

  const scopesApproved = scopeVersions.filter((v) => v.status === "approved")
    .length;
  const scopesVisible = scopeVersions.filter((v) => v.status !== "draft").length;

  return {
    project,
    scopes,
    unscopedMilestones,
    timeline,
    completion: {
      scopesApproved,
      scopesTotal: Math.max(scopesVisible, scopesApproved),
      milestonesDone: projectMilestones.filter(
        (m) => getMilestoneLifecycle(m).done
      ).length,
      milestonesTotal: projectMilestones.length,
      sprintsDone: projectSprints.filter((s) => s.status === "completed").length,
      sprintsTotal: projectSprints.length,
      clientApprovalsDone: clientDone.length,
      clientApprovalsTotal: clientRelevant.length,
      deliveryProgress: project.progress,
      status: project.status,
    },
  };
}
