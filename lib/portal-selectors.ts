import { clientProjectAccess } from "@/lib/mock-portals";
import type {
  Project,
  Milestone,
  ProjectDocument,
  Task,
  ActivityItem,
} from "@/lib/types";
import type {
  DeveloperAssignment,
  SessionUser,
  WorkSubmissionVersion,
} from "@/lib/portal-types";

/** Parent tasks need client sign-off unless explicitly opted out. */
export function taskNeedsClientApproval(task: Task) {
  if (task.parentId) return false;
  return task.requiresClientApproval !== false;
}

/** Normalize legacy seed/persisted tasks to the client-approval gate. */
export function normalizeTaskClientGate(task: Task): Task {
  if (task.parentId) {
    return {
      ...task,
      requiresClientApproval: false,
      clientApprovalStatus: "not_required",
      authorizedForClient: false,
    };
  }
  if (task.requiresClientApproval === false) {
    return {
      ...task,
      clientApprovalStatus: task.clientApprovalStatus ?? "not_required",
    };
  }
  if (task.status === "done" && !task.clientApprovalStatus) {
    return {
      ...task,
      requiresClientApproval: true,
      authorizedForClient: true,
      clientApprovalStatus: "approved",
    };
  }
  return {
    ...task,
    requiresClientApproval: true,
    authorizedForClient: task.authorizedForClient ?? false,
    clientApprovalStatus: task.clientApprovalStatus ?? "not_required",
  };
}

/** All client org IDs linked to the signed-in user (multi-workspace safe). */
export function linkedClientIds(user: SessionUser): string[] {
  const ids = new Set<string>();
  for (const id of user.clientIds ?? []) {
    if (id) ids.add(id);
  }
  if (user.clientId) ids.add(user.clientId);
  return [...ids];
}

export function clientProjects(projects: Project[], user: SessionUser) {
  const ids = linkedClientIds(user);
  if (ids.length === 0) return [];
  // Demo seed map (c1 → p1/p6). API mode uses real UUIDs — match any linked client.
  const demoMapped = new Set<string>();
  for (const id of ids) {
    const mapped = clientProjectAccess[id];
    if (mapped) mapped.forEach((pid) => demoMapped.add(pid));
  }
  if (demoMapped.size > 0) {
    return projects.filter(
      (p) => demoMapped.has(p.id) || ids.includes(p.clientId)
    );
  }
  return projects.filter((p) => ids.includes(p.clientId));
}

export function clientMilestones(
  milestones: Milestone[],
  projectIds: string[]
) {
  return milestones.filter((m) => projectIds.includes(m.projectId));
}

export function clientDocuments(
  documents: ProjectDocument[],
  projectIds: string[]
) {
  return documents.filter((d) => projectIds.includes(d.projectId));
}

export function clientPendingApprovals(
  work: WorkSubmissionVersion[],
  projectIds: string[]
) {
  return work.filter(
    (w) =>
      w.projectId &&
      projectIds.includes(w.projectId) &&
      w.requiresClientApproval &&
      w.authorizedForClient &&
      w.clientApprovalStatus === "pending"
  );
}

/** Client never sees Done until admin authorized + client approved. */
export function clientMilestoneDisplayStatus(
  milestone: Milestone,
  work: WorkSubmissionVersion[],
  tasks: Task[] = []
): Milestone["status"] {
  const linkedWork = work.filter(
    (w) => w.milestoneId === milestone.id && w.requiresClientApproval
  );
  const linkedTasks = tasks.filter(
    (t) =>
      t.milestoneId === milestone.id &&
      !t.parentId &&
      taskNeedsClientApproval(t)
  );
  const workApproved = linkedWork.some(
    (w) => w.clientApprovalStatus === "approved"
  );
  const tasksApproved =
    linkedTasks.length > 0 &&
    linkedTasks.every((t) => t.clientApprovalStatus === "approved");
  if (workApproved || tasksApproved) {
    return "completed";
  }
  const pendingClient =
    linkedWork.some(
      (w) => w.authorizedForClient && w.clientApprovalStatus === "pending"
    ) ||
    linkedTasks.some(
      (t) => t.authorizedForClient && t.clientApprovalStatus === "pending"
    );
  // Internal complete/missed must not leak as Done before client sign-off
  if (milestone.status === "completed" || milestone.status === "missed") {
    if (pendingClient) return "in_progress";
    return milestone.status === "missed" ? "missed" : "in_progress";
  }
  return milestone.status;
}

export function clientTaskDisplayLabel(task: Task): string {
  if (!taskNeedsClientApproval(task)) {
    if (task.status === "done") return "Done";
    if (task.status === "review") return "In review";
    if (task.status === "in_progress") return "In progress";
    if (task.status === "blocked") return "Blocked";
    return "Upcoming";
  }
  if (task.clientApprovalStatus === "approved") return "Done";
  if (
    task.authorizedForClient &&
    task.clientApprovalStatus === "pending"
  ) {
    return "Awaiting your approval";
  }
  if (task.clientApprovalStatus === "revision_requested") {
    return "Revisions requested";
  }
  if (task.clientApprovalStatus === "rejected") return "Rejected";
  if (task.status === "done" || task.status === "review") return "In review";
  if (task.status === "in_progress") return "In progress";
  if (task.status === "blocked") return "Blocked";
  return "Upcoming";
}

export function clientPendingTaskApprovals(
  tasks: Task[],
  projectIds: string[]
) {
  return tasks.filter(
    (t) =>
      !t.parentId &&
      projectIds.includes(t.projectId) &&
      taskNeedsClientApproval(t) &&
      t.authorizedForClient &&
      t.clientApprovalStatus === "pending"
  );
}

export function clientDeliverableDisplayLabel(
  work: WorkSubmissionVersion
): string {
  if (work.clientApprovalStatus === "approved") return "Done";
  if (work.clientApprovalStatus === "revision_requested") {
    return "Revisions requested";
  }
  if (work.clientApprovalStatus === "rejected") return "Rejected";
  if (work.authorizedForClient && work.clientApprovalStatus === "pending") {
    return "Awaiting your approval";
  }
  return "In review";
}

/** Task.assigneeId is profiles.id; SessionUser.id is the same profile id. */
export function isTaskAssignedToUser(task: Task, user: SessionUser) {
  return Boolean(task.assigneeId && task.assigneeId === user.id);
}

export function developerAssignments(
  assignments: DeveloperAssignment[],
  user: SessionUser
) {
  if (!user.developerId) return [];
  return assignments.filter((a) => a.developerId === user.developerId);
}

/** Direct project tasks assigned to this developer (not marketplace assignments). */
export function developerDirectTasks(tasks: Task[], user: SessionUser) {
  if (!user.id) return [];
  return tasks
    .filter((t) => isTaskAssignedToUser(t, user) && !t.parentId)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export function developerProjectIds(
  assignments: DeveloperAssignment[],
  user: SessionUser,
  tasks: Task[] = []
) {
  const fromAssignments = developerAssignments(assignments, user)
    .map((a) => a.projectId)
    .filter((id): id is string => Boolean(id));
  const fromTasks = developerDirectTasks(tasks, user).map((t) => t.projectId);
  return Array.from(new Set([...fromAssignments, ...fromTasks]));
}

export function developerProjects(
  projects: Project[],
  assignments: DeveloperAssignment[],
  user: SessionUser,
  tasks: Task[] = []
) {
  const ids = new Set(developerProjectIds(assignments, user, tasks));
  // Prefer explicit marketplace + direct-task links. When the API has already
  // scoped `projects` via project_members and client state has no links yet,
  // fall back to the server-scoped list so membership-only access still works.
  const linked = projects.filter((p) => ids.has(p.id));
  if (linked.length > 0 || ids.size > 0) {
    return linked.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }
  return [...projects].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

const ACTIVE_ASSIGNMENT_STATUSES = new Set([
  "not_started",
  "in_progress",
  "submitted",
  "revision_requested",
  "approved",
  "completed",
]);

/** Milestone IDs the developer owns via accepted marketplace assignments. */
export function developerAssignedMilestoneIds(
  assignments: DeveloperAssignment[],
  user: SessionUser
) {
  const myDevId = user.developerId;
  return new Set(
    assignments
      .filter(
        (a) =>
          a.milestoneId &&
          ACTIVE_ASSIGNMENT_STATUSES.has(a.status) &&
          (myDevId ? a.developerId === myDevId : true)
      )
      .map((a) => a.milestoneId as string)
  );
}

export function developerProjectTasks(
  tasks: Task[],
  projectId: string,
  opts?: {
    assignments?: DeveloperAssignment[];
    user?: SessionUser;
  }
) {
  const assignedMilestoneIds =
    opts?.assignments && opts?.user
      ? developerAssignedMilestoneIds(opts.assignments, opts.user)
      : null;
  return tasks
    .filter((t) => {
      if (t.projectId !== projectId || t.parentId) return false;
      if (!assignedMilestoneIds) return true;
      if (opts?.user && isTaskAssignedToUser(t, opts.user)) return true;
      return Boolean(t.milestoneId && assignedMilestoneIds.has(t.milestoneId));
    })
    .sort((a, b) => a.order - b.order);
}

export function developerMyTasks(
  tasks: Task[],
  projectId: string,
  user: SessionUser,
  assignments: DeveloperAssignment[] = []
) {
  const milestoneIds = developerAssignedMilestoneIds(assignments, user);
  return developerProjectTasks(tasks, projectId, { assignments, user }).filter(
    (t) =>
      isTaskAssignedToUser(t, user) ||
      Boolean(t.milestoneId && milestoneIds.has(t.milestoneId))
  );
}

export function developerProjectMilestones(
  milestones: Milestone[],
  projectId: string,
  assignments: DeveloperAssignment[] = [],
  user?: SessionUser,
  tasks: Task[] = []
) {
  const assignedIds = user
    ? developerAssignedMilestoneIds(assignments, user)
    : new Set<string>();
  const directTaskMilestoneIds = new Set(
    user
      ? tasks
          .filter(
            (t) =>
              t.projectId === projectId &&
              t.milestoneId &&
              isTaskAssignedToUser(t, user)
          )
          .map((t) => t.milestoneId as string)
      : []
  );
  return milestones
    .filter((m) => {
      if (m.projectId !== projectId) return false;
      if (!user) return true;
      if (assignedIds.size > 0 || directTaskMilestoneIds.size > 0) {
        return assignedIds.has(m.id) || directTaskMilestoneIds.has(m.id);
      }
      // Trust server-scoped list when client has no local assignment links yet.
      return true;
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export function developerProjectDocuments(
  documents: ProjectDocument[],
  projectId: string
) {
  return documents.filter((d) => d.projectId === projectId);
}

export function developerProjectActivity(
  activity: ActivityItem[],
  projectId: string,
  limit = 12
) {
  return activity.filter((a) => a.projectId === projectId).slice(0, limit);
}

export function productionStage(progress: number) {
  if (progress >= 100) return "Completed";
  if (progress >= 75) return "Final delivery";
  if (progress >= 50) return "Build & QA";
  if (progress >= 25) return "Design & planning";
  return "Discovery";
}
