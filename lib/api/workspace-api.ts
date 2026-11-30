import { apiFetch, setApiWorkspaceId } from "@/lib/api/client";
import { fetchMyWorkspaces } from "@/lib/api/auth";
import type {
  ActivityItem,
  Client,
  Milestone,
  MilestoneStatus,
  Project,
  ProjectComment,
  ProjectDocument,
  Submission,
  SubmissionStatus,
  Task,
  TaskClientApprovalStatus,
  TaskStatus,
  TeamMember,
  Workspace,
} from "@/lib/types";
import type {
  DeveloperAssignment,
  DeveloperProfile,
  DeveloperStatus,
  EarningRecord,
  Invoice,
  MarketplaceOpportunity,
  MessageThread,
  MessagingRecipient,
  OpportunityStatus,
  PortalMessage,
  PortalNotification,
  Quotation,
  QuotationStatus,
  WorkSubmissionVersion,
} from "@/lib/portal-types";

export interface WorkspaceBootstrap {
  workspace: Workspace;
  clients: Client[];
  team: TeamMember[];
  projects: Project[];
  tasks: Task[];
  milestones: Milestone[];
  documents: ProjectDocument[];
  comments: ProjectComment[];
  submissions: Submission[];
  activity: ActivityItem[];
  opportunities: MarketplaceOpportunity[];
  quotations: Quotation[];
  assignments: DeveloperAssignment[];
  workSubmissions: WorkSubmissionVersion[];
  threads: MessageThread[];
  messages: PortalMessage[];
  invoices: Invoice[];
  earnings: EarningRecord[];
  portalNotifications: PortalNotification[];
  developers: DeveloperProfile[];
  savedOpportunityIds: string[];
}

export async function loadWorkspaceBootstrap(workspaceId: string) {
  setApiWorkspaceId(workspaceId);
  return apiFetch<WorkspaceBootstrap>(
    `/api/workspaces/${workspaceId}/bootstrap`,
    { workspaceId }
  );
}

export async function listApiWorkspaces(): Promise<Workspace[]> {
  const rows = await fetchMyWorkspaces();
  return rows.map((w) => ({
    id: w.id,
    name: w.name,
    plan: w.plan,
    color: w.color ?? "",
    companyName: w.companyName ?? undefined,
    seats: w.seats,
    status: (w.status as Workspace["status"]) ?? "active",
  }));
}

export function createApiWorkspace(input: {
  name: string;
  companyName?: string;
  plan?: string;
  color?: string;
  seats?: number;
}) {
  return apiFetch<Workspace>("/api/workspaces", {
    method: "POST",
    body: JSON.stringify({
      name: input.name,
      companyName: input.companyName,
      plan: input.plan,
      color: input.color,
      seats: input.seats,
    }),
  });
}

export function patchApiWorkspace(
  workspaceId: string,
  patch: Partial<{
    name: string;
    companyName: string;
    plan: string;
    color: string;
    seats: number;
    status: string;
  }>
) {
  return apiFetch<Workspace>(`/api/workspaces/${workspaceId}`, {
    method: "PATCH",
    workspaceId,
    body: JSON.stringify(patch),
  });
}

export function inviteApiMember(
  workspaceId: string,
  input: {
    email: string;
    fullName: string;
    role: "tenant_admin" | "project_manager" | "internal_member";
  }
) {
  return apiFetch<TeamMember & { inviteActionLink?: string }>(
    `/api/workspaces/${workspaceId}/members/invite`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(input),
    }
  );
}

export function patchApiMember(
  workspaceId: string,
  memberId: string,
  patch: { role?: string; active?: boolean }
) {
  return apiFetch<TeamMember>(
    `/api/workspaces/${workspaceId}/members/${memberId}`,
    {
      method: "PATCH",
      workspaceId,
      body: JSON.stringify(patch),
    }
  );
}

export type ChangeOrder = {
  id: string;
  workspaceId: string;
  projectId: string | null;
  assignmentId: string | null;
  title: string;
  reason: string;
  status: string;
  previousBudget: number | null;
  newBudget: number | null;
  previousDeadline: string | null;
  newDeadline: string | null;
  scopeDelta: string;
  createdAt: string;
};

export function listApiChangeOrders(workspaceId: string) {
  return apiFetch<ChangeOrder[]>(
    `/api/workspaces/${workspaceId}/change-orders`,
    { workspaceId }
  );
}

export function createApiChangeOrder(
  workspaceId: string,
  input: {
    title: string;
    reason?: string;
    projectId?: string | null;
    assignmentId?: string | null;
    newBudget?: number | null;
    newDeadline?: string | null;
    scopeDelta?: string;
  }
) {
  return apiFetch<ChangeOrder>(
    `/api/workspaces/${workspaceId}/change-orders`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(input),
    }
  );
}

export function resolveApiChangeOrder(
  workspaceId: string,
  changeOrderId: string,
  decision: "approved" | "rejected"
) {
  return apiFetch<ChangeOrder>(
    `/api/workspaces/${workspaceId}/change-orders/${changeOrderId}/resolve`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify({ decision }),
    }
  );
}

export function createApiClient(
  workspaceId: string,
  client: Omit<Client, "id"> & { id?: string; inviteToPortal?: boolean }
) {
  return apiFetch<Client>(`/api/workspaces/${workspaceId}/clients`, {
    method: "POST",
    workspaceId,
    body: JSON.stringify({
      name: client.name,
      industry: client.industry,
      contactName: client.contactName,
      email: client.email,
      phone: client.phone,
      status: client.status,
      notes: client.notes,
      inviteToPortal: client.inviteToPortal === true,
    }),
  });
}

export function inviteApiClient(
  workspaceId: string,
  clientId: string,
  email?: string
) {
  return apiFetch<Client>(
    `/api/workspaces/${workspaceId}/clients/${clientId}/invite`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(email ? { email } : {}),
    }
  );
}

export function patchApiClient(
  workspaceId: string,
  clientId: string,
  patch: Partial<Client>
) {
  return apiFetch<Client>(`/api/workspaces/${workspaceId}/clients/${clientId}`, {
    method: "PATCH",
    workspaceId,
    body: JSON.stringify({
      name: patch.name,
      industry: patch.industry,
      contactName: patch.contactName,
      email: patch.email,
      phone: patch.phone,
      status: patch.status,
      notes: patch.notes,
    }),
  });
}

export function createApiProject(workspaceId: string, project: Project) {
  return apiFetch<Project>(`/api/workspaces/${workspaceId}/projects`, {
    method: "POST",
    workspaceId,
    body: JSON.stringify({
      name: project.name,
      description: project.description,
      objectives: project.objectives,
      scopeText: project.scopeText,
      scopeDocumentId: project.scopeDocumentId,
      contractType: project.contractType,
      clientId: project.clientId,
      managerProfileId: project.managerId || undefined,
      status: project.status,
      priority: project.priority,
      startDate: project.startDate || undefined,
      dueDate: project.dueDate || undefined,
      teamSize: project.teamSize,
      budget: project.budget,
      spent: project.spent,
      currency: project.currency,
    }),
  });
}

export function patchApiProject(
  workspaceId: string,
  projectId: string,
  patch: Partial<Project>
) {
  return apiFetch<Project>(
    `/api/workspaces/${workspaceId}/projects/${projectId}`,
    {
      method: "PATCH",
      workspaceId,
      body: JSON.stringify({
        name: patch.name,
        description: patch.description,
        objectives: patch.objectives,
        scopeText: patch.scopeText,
        scopeDocumentId: patch.scopeDocumentId,
        contractType: patch.contractType,
        clientId: patch.clientId,
        managerProfileId: patch.managerId,
        status: patch.status,
        progress: patch.progress,
        priority: patch.priority,
        startDate: patch.startDate,
        dueDate: patch.dueDate,
        teamSize: patch.teamSize,
        budget: patch.budget,
        spent: patch.spent,
        currency: patch.currency,
        archived: patch.archived,
      }),
    }
  );
}

export function archiveApiProject(workspaceId: string, projectId: string) {
  return apiFetch<Project>(
    `/api/workspaces/${workspaceId}/projects/${projectId}/archive`,
    { method: "POST", workspaceId }
  );
}

export function deleteApiProject(
  workspaceId: string,
  projectId: string,
  confirmName: string
) {
  return apiFetch<{
    id: string;
    deleted: true;
    alreadyDeleted?: boolean;
    storage?: { deleted: number; skipped: number; errors: string[] };
    summary?: Record<string, number>;
  }>(`/api/workspaces/${workspaceId}/projects/${projectId}`, {
    method: "DELETE",
    workspaceId,
    body: JSON.stringify({ confirmName }),
  });
}

export function createApiTask(workspaceId: string, task: Task) {
  return apiFetch<Task>(`/api/workspaces/${workspaceId}/tasks`, {
    method: "POST",
    workspaceId,
    body: JSON.stringify({
      projectId: task.projectId,
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
      startDate: task.startDate || undefined,
      dueDate: task.dueDate || undefined,
      assigneeProfileId: task.assigneeId || undefined,
      parentId: task.parentId,
      milestoneId: task.milestoneId,
      sortOrder: task.order,
      requiresClientApproval: task.requiresClientApproval,
      dependsOn: task.dependsOn,
      acceptanceCriteria: task.acceptanceCriteria,
      requiredSkills: task.requiredSkills,
      estimatedHours: task.estimatedHours,
      deliverables: task.deliverables,
      source: task.source,
    }),
  });
}

export function patchApiTask(
  workspaceId: string,
  taskId: string,
  patch: Partial<Task>
) {
  return apiFetch<Task>(`/api/workspaces/${workspaceId}/tasks/${taskId}`, {
    method: "PATCH",
    workspaceId,
    body: JSON.stringify({
      title: patch.title,
      description: patch.description,
      status: patch.status,
      priority: patch.priority,
      startDate: patch.startDate,
      dueDate: patch.dueDate,
      assigneeProfileId: patch.assigneeId,
      parentId: patch.parentId,
      milestoneId: patch.milestoneId,
      sortOrder: patch.order,
      requiresClientApproval: patch.requiresClientApproval,
      dependsOn: patch.dependsOn,
      acceptanceCriteria: patch.acceptanceCriteria,
      requiredSkills: patch.requiredSkills,
      estimatedHours: patch.estimatedHours,
      deliverables: patch.deliverables,
    }),
  });
}

export function patchApiTaskStatus(
  workspaceId: string,
  taskId: string,
  status: TaskStatus
) {
  return apiFetch<Task>(
    `/api/workspaces/${workspaceId}/tasks/${taskId}/status`,
    {
      method: "PATCH",
      workspaceId,
      body: JSON.stringify({ status }),
    }
  );
}

export function authorizeApiTask(workspaceId: string, taskId: string) {
  return apiFetch<Task>(
    `/api/workspaces/${workspaceId}/tasks/${taskId}/authorize-client`,
    { method: "POST", workspaceId }
  );
}

export function clientReviewApiTask(
  workspaceId: string,
  taskId: string,
  decision: Extract<
    TaskClientApprovalStatus,
    "approved" | "revision_requested" | "rejected"
  >,
  note?: string
) {
  return apiFetch<Task>(
    `/api/workspaces/${workspaceId}/tasks/${taskId}/client-review`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify({ decision, note }),
    }
  );
}

export function deleteApiTask(workspaceId: string, taskId: string) {
  return apiFetch<{ ok: true }>(
    `/api/workspaces/${workspaceId}/tasks/${taskId}`,
    { method: "DELETE", workspaceId }
  );
}

export function createApiMilestone(workspaceId: string, milestone: Milestone) {
  return apiFetch<Milestone>(`/api/workspaces/${workspaceId}/milestones`, {
    method: "POST",
    workspaceId,
    body: JSON.stringify({
      projectId: milestone.projectId,
      title: milestone.title,
      description: milestone.description,
      publicDescription: milestone.publicDescription,
      dueDate: milestone.dueDate || undefined,
      status: milestone.status,
      progress: milestone.progress,
      deliverables: milestone.deliverables,
      acceptanceCriteria: milestone.acceptanceCriteria,
      requiredSkills: milestone.requiredSkills,
      dependencyIds: milestone.dependencyIds,
      estimatedDays: milestone.estimatedDays ?? undefined,
      clientPrice: milestone.clientPrice,
      developerBudget: milestone.developerBudget,
      currency: milestone.currency,
      planStatus: milestone.planStatus,
      source: milestone.source,
      sortOrder: milestone.sortOrder,
    }),
  });
}

export function patchApiMilestone(
  workspaceId: string,
  milestoneId: string,
  patch: Partial<Milestone>
) {
  return apiFetch<Milestone>(
    `/api/workspaces/${workspaceId}/milestones/${milestoneId}`,
    {
      method: "PATCH",
      workspaceId,
      body: JSON.stringify({
        ...patch,
        publicDescription: patch.publicDescription,
        acceptanceCriteria: patch.acceptanceCriteria,
        requiredSkills: patch.requiredSkills,
        estimatedDays: patch.estimatedDays,
        clientPrice: patch.clientPrice,
        developerBudget: patch.developerBudget,
        planStatus: patch.planStatus,
        sortOrder: patch.sortOrder,
      }),
    }
  );
}

export function approveApiMilestone(workspaceId: string, milestoneId: string) {
  return apiFetch<Milestone>(
    `/api/workspaces/${workspaceId}/milestones/${milestoneId}/approve`,
    { method: "POST", workspaceId, body: "{}" }
  );
}

export function fundApiMilestone(
  workspaceId: string,
  milestoneId: string,
  body?: {
    reference?: string;
    note?: string;
    status?: string;
  }
) {
  return apiFetch<{
    milestoneId: string;
    fundingStatus: string;
    fundedAt?: string;
    fundingReference?: string;
    manual: boolean;
    provider: string;
  }>(`/api/workspaces/${workspaceId}/milestones/${milestoneId}/fund`, {
    method: "POST",
    workspaceId,
    body: JSON.stringify(body ?? { status: "funded" }),
  });
}

export function approveApiMilestoneDelivery(
  workspaceId: string,
  milestoneId: string,
  body?: { submissionId?: string; note?: string }
) {
  return apiFetch<{
    earning: EarningRecord;
    clearanceDays: number;
    policy: {
      clearanceDays: number;
      requireFundingBeforeWork: boolean;
      paymentProviderConfigured: boolean;
      provider: string;
      manualPayoutAllowed: boolean;
    };
  }>(
    `/api/workspaces/${workspaceId}/milestones/${milestoneId}/approve-delivery`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body ?? {}),
    }
  );
}

export function previewPublishApiMilestone(
  workspaceId: string,
  milestoneId: string
) {
  return apiFetch<Record<string, unknown>>(
    `/api/workspaces/${workspaceId}/milestones/${milestoneId}/publish-preview`,
    { workspaceId }
  );
}

export function publishApiMilestone(
  workspaceId: string,
  milestoneId: string,
  body?: Record<string, unknown>
) {
  return apiFetch<{
    milestone: Milestone;
    opportunityId: string;
    preview: Record<string, unknown>;
    marginPreview?: Record<string, unknown>;
  }>(`/api/workspaces/${workspaceId}/milestones/${milestoneId}/publish`, {
    method: "POST",
    workspaceId,
    body: JSON.stringify(body ?? {}),
  });
}

export function generateApiMilestones(
  workspaceId: string,
  projectId: string,
  opts?: {
    scopeText?: string;
    persist?: boolean;
    mode?: "append" | "replace_unedited";
  }
) {
  return apiFetch<{
    provider: string;
    suggestions: unknown[];
    milestones: Milestone[];
  }>("/api/ai/milestones/generate", {
    method: "POST",
    body: JSON.stringify({
      workspaceId,
      projectId,
      persist: opts?.persist !== false,
      scopeText: opts?.scopeText,
      mode: opts?.mode ?? "append",
    }),
  });
}

export function fetchAiStatus() {
  return apiFetch<{
    milestoneGeneration: "available" | "unavailable";
    taskGeneration?: "available" | "unavailable";
    provider: string | null;
  }>("/api/ai/status");
}

export function reorderApiMilestones(
  workspaceId: string,
  projectId: string,
  orderedIds: string[]
) {
  return apiFetch<Milestone[]>(
    `/api/workspaces/${workspaceId}/milestones/reorder`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify({ projectId, orderedIds }),
    }
  );
}

export function duplicateApiMilestone(
  workspaceId: string,
  milestoneId: string
) {
  return apiFetch<Milestone>(
    `/api/workspaces/${workspaceId}/milestones/${milestoneId}/duplicate`,
    { method: "POST", workspaceId, body: "{}" }
  );
}

export function approveApiProductionPlan(
  workspaceId: string,
  projectId: string,
  milestoneIds?: string[]
) {
  return apiFetch<{
    project: Project;
    milestones: Milestone[];
    approvedMilestoneCount: number;
  }>(`/api/workspaces/${workspaceId}/production-plan/approve`, {
    method: "POST",
    workspaceId,
    body: JSON.stringify({ projectId, milestoneIds }),
  });
}

export function generateApiMilestoneTasks(
  workspaceId: string,
  milestoneId: string,
  opts?: {
    persist?: boolean;
    replaceUnedited?: boolean;
    mode?: "skip_if_present" | "replace_unedited";
  }
) {
  return apiFetch<{
    provider: string;
    suggestions: unknown[];
    tasks: Task[];
    milestoneId: string;
    projectId?: string;
    skipped?: boolean;
    reason?: string;
    message?: string;
    createdCount?: number;
    existingAiTaskCount?: number;
  }>(
    `/api/workspaces/${workspaceId}/milestones/${milestoneId}/generate-tasks`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify({
        persist: opts?.persist !== false,
        replaceUnedited: Boolean(opts?.replaceUnedited),
        mode:
          opts?.mode ??
          (opts?.replaceUnedited ? "replace_unedited" : "skip_if_present"),
      }),
    }
  );
}

export function generateApiAllProjectTasks(
  workspaceId: string,
  projectId: string,
  opts?: { mode?: "skip_if_present" | "replace_unedited" }
) {
  return apiFetch<{
    projectId: string;
    mode: string;
    milestoneCount: number;
    generated: number;
    skipped: number;
    failed: number;
    planApproved: boolean;
    published: boolean;
    results: Array<{
      milestoneId: string;
      title: string;
      skipped?: boolean;
      createdCount?: number;
      error?: string;
    }>;
  }>(`/api/workspaces/${workspaceId}/production-plan/generate-all-tasks`, {
    method: "POST",
    workspaceId,
    body: JSON.stringify({
      projectId,
      mode: opts?.mode ?? "skip_if_present",
    }),
  });
}

export function reorderApiPlanTasks(
  workspaceId: string,
  body: {
    projectId: string;
    milestoneId?: string;
    orderedIds: string[];
  }
) {
  return apiFetch<{ reordered: number }>(
    `/api/workspaces/${workspaceId}/production-plan/reorder-tasks`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body),
    }
  );
}

export function fetchMilestoneProfitability(
  workspaceId: string,
  query?: Record<string, string | undefined>
) {
  const params = new URLSearchParams();
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v) params.set(k, v);
    }
  }
  const qs = params.toString();
  return apiFetch<{
    totals: Record<string, number | null>;
    milestones: Array<Record<string, unknown>>;
    note: string;
  }>(
    `/api/workspaces/${workspaceId}/finance/profitability${qs ? `?${qs}` : ""}`,
    { workspaceId }
  );
}

export type DeveloperReviewDto = {
  id: string;
  workspaceId: string;
  projectId: string;
  milestoneId: string;
  assignmentId: string;
  clientProfileId: string;
  developerProfileId: string;
  overallRating: number;
  communication: number;
  workQuality: number;
  timeliness: number;
  professionalism: number;
  feedback: string;
  moderationStatus: "pending" | "visible" | "hidden" | "flagged" | string;
  developerName?: string;
  clientName?: string;
  milestoneTitle?: string;
  projectName?: string;
  createdAt?: string | null;
};

export function createApiDeveloperReview(
  workspaceId: string,
  body: {
    milestoneId: string;
    overallRating: number;
    communication: number;
    workQuality: number;
    timeliness: number;
    professionalism: number;
    feedback?: string;
  }
) {
  return apiFetch<DeveloperReviewDto>(
    `/api/workspaces/${workspaceId}/reviews`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body),
    }
  );
}

export function fetchApiDeveloperReviews(
  workspaceId: string,
  query?: {
    milestoneId?: string;
    developerId?: string;
    moderationStatus?: string;
  }
) {
  const params = new URLSearchParams();
  if (query?.milestoneId) params.set("milestoneId", query.milestoneId);
  if (query?.developerId) params.set("developerId", query.developerId);
  if (query?.moderationStatus)
    params.set("moderationStatus", query.moderationStatus);
  const qs = params.toString();
  return apiFetch<DeveloperReviewDto[]>(
    `/api/workspaces/${workspaceId}/reviews${qs ? `?${qs}` : ""}`,
    { workspaceId }
  );
}

export function moderateApiDeveloperReview(
  workspaceId: string,
  reviewId: string,
  moderationStatus: "visible" | "hidden" | "flagged"
) {
  return apiFetch<DeveloperReviewDto>(
    `/api/workspaces/${workspaceId}/reviews/${reviewId}/moderation`,
    {
      method: "PATCH",
      workspaceId,
      body: JSON.stringify({ moderationStatus }),
    }
  );
}

export function patchApiMilestoneStatus(
  workspaceId: string,
  milestoneId: string,
  status: MilestoneStatus
) {
  return apiFetch<Milestone>(
    `/api/workspaces/${workspaceId}/milestones/${milestoneId}/status`,
    {
      method: "PATCH",
      workspaceId,
      body: JSON.stringify({ status }),
    }
  );
}

export function deleteApiMilestone(workspaceId: string, milestoneId: string) {
  return apiFetch<{ ok: true }>(
    `/api/workspaces/${workspaceId}/milestones/${milestoneId}`,
    { method: "DELETE", workspaceId }
  );
}

export function createApiOpportunity(
  workspaceId: string,
  opp: Omit<MarketplaceOpportunity, "id" | "publishedAt"> & {
    status?: OpportunityStatus;
  }
) {
  return apiFetch<MarketplaceOpportunity>(
    `/api/workspaces/${workspaceId}/opportunities`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(opp),
    }
  );
}

export function patchApiOpportunity(
  workspaceId: string,
  id: string,
  patch: Partial<MarketplaceOpportunity>
) {
  return apiFetch<MarketplaceOpportunity>(
    `/api/workspaces/${workspaceId}/opportunities/${id}`,
    {
      method: "PATCH",
      workspaceId,
      body: JSON.stringify(patch),
    }
  );
}

export function deleteApiOpportunity(workspaceId: string, id: string) {
  return apiFetch<{ ok: true }>(
    `/api/workspaces/${workspaceId}/opportunities/${id}`,
    { method: "DELETE", workspaceId }
  );
}

export function saveApiOpportunity(workspaceId: string, opportunityId: string) {
  return apiFetch<{ ok: true }>(
    `/api/workspaces/${workspaceId}/opportunities/${opportunityId}/save`,
    { method: "POST", workspaceId }
  );
}

export function unsaveApiOpportunity(
  workspaceId: string,
  opportunityId: string
) {
  return apiFetch<{ ok: true }>(
    `/api/workspaces/${workspaceId}/opportunities/${opportunityId}/unsave`,
    { method: "POST", workspaceId }
  );
}

export function submitApiQuotation(
  workspaceId: string,
  quotation: Omit<Quotation, "id" | "submittedAt" | "status">
) {
  return apiFetch<Quotation>(`/api/workspaces/${workspaceId}/quotations`, {
    method: "POST",
    workspaceId,
    body: JSON.stringify(quotation),
  });
}

export function patchApiQuotation(
  workspaceId: string,
  quotationId: string,
  patch: {
    status?: QuotationStatus;
    rejectionReason?: string;
    adminNotes?: string;
    price?: number;
    estimatedDays?: number;
    coverMessage?: string;
    approach?: string;
    understanding?: string;
    relevantExperience?: string;
    portfolioLinks?: string[];
    attachments?: string[];
  }
) {
  return apiFetch<Quotation>(
    `/api/workspaces/${workspaceId}/quotations/${quotationId}`,
    {
      method: "PATCH",
      workspaceId,
      body: JSON.stringify(patch),
    }
  );
}

export function acceptApiQuotation(
  workspaceId: string,
  quotationId: string,
  body?: {
    approvedAmount?: number;
    approvedDays?: number;
    note?: string;
  }
) {
  return apiFetch<{ quotation: Quotation; assignment: DeveloperAssignment }>(
    `/api/workspaces/${workspaceId}/quotations/${quotationId}/accept`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body ?? {}),
    }
  );
}

export function acceptApiFixedOpportunity(
  workspaceId: string,
  opportunityId: string,
  developerId: string
) {
  return apiFetch<DeveloperAssignment>(
    `/api/workspaces/${workspaceId}/opportunities/${opportunityId}/accept-fixed`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify({ developerProfileId: developerId }),
    }
  );
}

export function confirmApiAssignment(workspaceId: string, assignmentId: string) {
  return apiFetch<{
    id: string;
    status: string;
    taskAssignment?: {
      assigned: number;
      skippedAlreadyOwned: number;
      skippedInternal: number;
      eligibleTotal: number;
      taskTotal: number;
      warningNoTasks: boolean;
    };
  }>(`/api/workspaces/${workspaceId}/assignments/${assignmentId}/confirm`, {
    method: "POST",
    workspaceId,
  });
}

export function assignApiAssignmentTasks(
  workspaceId: string,
  assignmentId: string
) {
  return apiFetch<{
    assigned: number;
    skippedAlreadyOwned: number;
    skippedInternal: number;
    eligibleTotal: number;
    taskTotal: number;
    warningNoTasks: boolean;
  }>(
    `/api/workspaces/${workspaceId}/assignments/${assignmentId}/assign-tasks`,
    { method: "POST", workspaceId }
  );
}

export function rejectApiAssignment(
  workspaceId: string,
  assignmentId: string,
  body?: { reason?: string; forceReopen?: boolean }
) {
  return apiFetch<{
    id: string;
    rejected: boolean;
    reopened?: boolean;
    reopenBlockedReason?: string | null;
  }>(`/api/workspaces/${workspaceId}/assignments/${assignmentId}/reject`, {
    method: "POST",
    workspaceId,
    body: JSON.stringify(body ?? {}),
  });
}

export function fetchApiFeeSettings(workspaceId: string) {
  return apiFetch<{
    id: string | null;
    platformFeePercent: number;
    fixedFee: number;
    effectiveFrom: string;
    notes: string | null;
  }>(`/api/workspaces/${workspaceId}/finance/fee-settings`, { workspaceId });
}

export function putApiFeeSettings(
  workspaceId: string,
  body: {
    platformFeePercent: number;
    fixedFee?: number;
    effectiveFrom?: string;
    notes?: string;
  }
) {
  return apiFetch<{
    id: string;
    platformFeePercent: number;
    fixedFee: number;
    preview: { grossAmount: number; platformFee: number; netAmount: number };
  }>(`/api/workspaces/${workspaceId}/finance/fee-settings`, {
    method: "PUT",
    workspaceId,
    body: JSON.stringify(body),
  });
}

export function resolveApiPayoutHold(
  workspaceId: string,
  holdId: string,
  body?: { note?: string }
) {
  return apiFetch<{ holdId: string; earningId: string; payoutStatus: string }>(
    `/api/workspaces/${workspaceId}/payout-holds/${holdId}/resolve`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body ?? {}),
    }
  );
}

export function patchApiAssignment(
  workspaceId: string,
  assignmentId: string,
  patch: Partial<DeveloperAssignment>
) {
  return apiFetch<DeveloperAssignment>(
    `/api/workspaces/${workspaceId}/assignments/${assignmentId}`,
    {
      method: "PATCH",
      workspaceId,
      body: JSON.stringify(patch),
    }
  );
}

export function requestApiExtension(
  workspaceId: string,
  assignmentId: string,
  requestedDeadline: string,
  reason: string
) {
  return apiFetch<DeveloperAssignment>(
    `/api/workspaces/${workspaceId}/assignments/${assignmentId}/extensions`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify({ requestedDeadline, reason }),
    }
  );
}

export function resolveApiExtension(
  workspaceId: string,
  assignmentId: string,
  decision: "approved" | "rejected"
) {
  return apiFetch<{ id: string; status: string; assignmentId: string }>(
    `/api/workspaces/${workspaceId}/assignments/${assignmentId}/extensions/resolve`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify({ status: decision }),
    }
  );
}

export function requestApiTaskExtension(
  workspaceId: string,
  taskId: string,
  requestedDueDate: string,
  reason: string
) {
  return apiFetch<{
    id: string;
    requestedDueDate: string;
    reason: string;
    status: string;
    task: import("@/lib/types").Task;
  }>(`/api/workspaces/${workspaceId}/tasks/${taskId}/extensions`, {
    method: "POST",
    workspaceId,
    body: JSON.stringify({ requestedDueDate, reason }),
  });
}

export function resolveApiTaskExtension(
  workspaceId: string,
  taskId: string,
  decision: "approved" | "rejected"
) {
  return apiFetch<{
    id: string;
    status: string;
    task: import("@/lib/types").Task;
  }>(`/api/workspaces/${workspaceId}/tasks/${taskId}/extensions/resolve`, {
    method: "POST",
    workspaceId,
    body: JSON.stringify({ status: decision }),
  });
}

export function createApiWorkSubmission(
  workspaceId: string,
  submission: {
    assignmentId?: string;
    taskId?: string;
    title: string;
    description?: string;
    repoUrl?: string;
    deployUrl?: string;
    designUrl?: string;
    files?: string[];
    screenshots?: string[];
    testingNotes?: string;
    projectId?: string;
    milestoneId?: string | null;
    requiresClientApproval?: boolean;
  }
) {
  return apiFetch<WorkSubmissionVersion>(
    `/api/workspaces/${workspaceId}/submissions`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(submission),
    }
  );
}

export function reviewApiWorkSubmission(
  workspaceId: string,
  submissionId: string,
  status: Extract<SubmissionStatus, "approved" | "rejected" | "in_review">,
  reviewNote?: string,
  authorizeClient?: boolean
) {
  // UI "Request revision" uses rejected/in_review — both become revision_requested
  const decision =
    status === "approved"
      ? "approved"
      : "revision_requested";
  return apiFetch<WorkSubmissionVersion>(
    `/api/workspaces/${workspaceId}/submissions/${submissionId}/review`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify({ decision, note: reviewNote }),
    }
  ).then(async (reviewed) => {
    if (authorizeClient && decision === "approved") {
      return authorizeApiSubmission(workspaceId, submissionId, reviewNote);
    }
    return reviewed;
  });
}

export function authorizeApiSubmission(
  workspaceId: string,
  submissionId: string,
  note?: string
) {
  return apiFetch<WorkSubmissionVersion>(
    `/api/workspaces/${workspaceId}/submissions/${submissionId}/authorize-client`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify({ note }),
    }
  );
}

export function clientReviewApiWork(
  workspaceId: string,
  submissionId: string,
  decision: "approved" | "revision_requested" | "rejected",
  note?: string
) {
  return apiFetch<WorkSubmissionVersion>(
    `/api/workspaces/${workspaceId}/submissions/${submissionId}/client-review`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify({ decision, note }),
    }
  );
}

export function createApiThread(
  workspaceId: string,
  input: {
    subject?: string;
    visibility?: MessageThread["visibility"];
    projectId?: string | null;
    assignmentId?: string | null;
    recipientProfileId: string;
    participantProfileIds?: string[];
    body: string;
  }
) {
  return apiFetch<MessageThread>(`/api/workspaces/${workspaceId}/threads`, {
    method: "POST",
    workspaceId,
    body: JSON.stringify(input),
  });
}

export function listApiThreads(workspaceId: string) {
  return apiFetch<MessageThread[]>(`/api/workspaces/${workspaceId}/threads`, {
    workspaceId,
  });
}

export function listApiMessagingRecipients(workspaceId: string) {
  return apiFetch<MessagingRecipient[]>(
    `/api/workspaces/${workspaceId}/messaging/recipients`,
    { workspaceId }
  );
}

export function listApiThreadMessages(
  workspaceId: string,
  threadId: string,
  opts?: { limit?: number; before?: string }
) {
  const params = new URLSearchParams();
  if (opts?.limit) params.set("limit", String(opts.limit));
  if (opts?.before) params.set("before", opts.before);
  const q = params.toString();
  return apiFetch<PortalMessage[]>(
    `/api/workspaces/${workspaceId}/threads/${threadId}/messages${q ? `?${q}` : ""}`,
    { workspaceId }
  );
}

export function sendApiMessage(
  workspaceId: string,
  message: Omit<PortalMessage, "id" | "createdAt" | "read">
) {
  return apiFetch<PortalMessage>(
    `/api/workspaces/${workspaceId}/threads/${message.threadId}/messages`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify({
        body: message.body,
        visibility: message.visibility,
        attachmentName: message.attachmentName,
      }),
    }
  );
}

export function markApiThreadRead(workspaceId: string, threadId: string) {
  return apiFetch<MessageThread>(
    `/api/workspaces/${workspaceId}/threads/${threadId}/read`,
    {
      method: "POST",
      workspaceId,
    }
  );
}

export function createApiDocument(
  workspaceId: string,
  doc: Omit<ProjectDocument, "id" | "uploadedAt"> & { storagePath?: string }
) {
  return apiFetch<ProjectDocument>(`/api/workspaces/${workspaceId}/documents`, {
    method: "POST",
    workspaceId,
    body: JSON.stringify({
      projectId: doc.projectId,
      name: doc.name,
      type: doc.type,
      sizeLabel: doc.sizeLabel,
      version: doc.version,
      url: doc.url,
      storagePath: doc.storagePath,
    }),
  });
}

export function deleteApiDocument(workspaceId: string, documentId: string) {
  return apiFetch<{ ok: true }>(
    `/api/workspaces/${workspaceId}/documents/${documentId}`,
    { method: "DELETE", workspaceId }
  );
}

export type ProductionTemplate = {
  id: string;
  workspaceId: string | null;
  code: string;
  name: string;
  description: string;
  stages: unknown;
  isSystem: boolean;
};

export function listApiProductionTemplates(workspaceId: string) {
  return apiFetch<ProductionTemplate[]>(
    `/api/workspaces/${workspaceId}/production-templates`,
    { workspaceId }
  );
}

export function createApiProductionTemplate(
  workspaceId: string,
  input: {
    code: string;
    name: string;
    description?: string;
    stages?: unknown;
  }
) {
  return apiFetch<ProductionTemplate>(
    `/api/workspaces/${workspaceId}/production-templates`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(input),
    }
  );
}

export function createApiComment(
  workspaceId: string,
  comment: Omit<ProjectComment, "id" | "createdAt">
) {
  return apiFetch<ProjectComment>(`/api/workspaces/${workspaceId}/comments`, {
    method: "POST",
    workspaceId,
    body: JSON.stringify(comment),
  });
}

export type NotificationsListResponse = {
  items: PortalNotification[];
  total: number;
  unreadCount: number;
  limit: number;
  offset: number;
};

export function listApiNotifications(
  workspaceId: string,
  query?: {
    status?: "all" | "unread" | "read";
    category?: string;
    q?: string;
    limit?: number;
    offset?: number;
  }
) {
  const params = new URLSearchParams();
  if (query?.status && query.status !== "all") params.set("status", query.status);
  if (query?.category) params.set("category", query.category);
  if (query?.q) params.set("q", query.q);
  if (query?.limit) params.set("limit", String(query.limit));
  if (query?.offset) params.set("offset", String(query.offset));
  const qs = params.toString();
  return apiFetch<NotificationsListResponse>(
    `/api/workspaces/${workspaceId}/notifications${qs ? `?${qs}` : ""}`,
    { workspaceId }
  );
}

export function markApiNotificationRead(
  workspaceId: string,
  notificationId: string
) {
  return apiFetch<{ id: string; read: boolean }>(
    `/api/workspaces/${workspaceId}/notifications/${notificationId}/read`,
    { method: "POST", workspaceId }
  );
}

export function markApiNotificationUnread(
  workspaceId: string,
  notificationId: string
) {
  return apiFetch<{ id: string; read: boolean }>(
    `/api/workspaces/${workspaceId}/notifications/${notificationId}/unread`,
    { method: "POST", workspaceId }
  );
}

export function markApiAllNotificationsRead(workspaceId: string) {
  return apiFetch<{ updated: number }>(
    `/api/workspaces/${workspaceId}/notifications/read-all`,
    { method: "POST", workspaceId }
  );
}

export function dismissApiNotification(
  workspaceId: string,
  notificationId: string
) {
  return apiFetch<{ id: string; dismissed: boolean }>(
    `/api/workspaces/${workspaceId}/notifications/${notificationId}/dismiss`,
    { method: "POST", workspaceId }
  );
}

export function listApiInvoices(workspaceId: string) {
  return apiFetch<Invoice[]>(`/api/workspaces/${workspaceId}/invoices`, {
    workspaceId,
  });
}

export function createApiInvoice(
  workspaceId: string,
  invoice: Partial<Invoice> & {
    clientId: string;
    amount?: number;
    items?: Invoice["items"];
    saveAs?: "draft" | "send";
    paymentTerms?: string;
  }
) {
  return apiFetch<Invoice>(`/api/workspaces/${workspaceId}/invoices`, {
    method: "POST",
    workspaceId,
    body: JSON.stringify({
      clientId: invoice.clientId,
      projectId: invoice.projectId || null,
      number: invoice.number,
      amount: invoice.amount,
      currency: invoice.currency,
      status: invoice.status,
      issuedAt: invoice.issuedAt,
      dueAt: invoice.dueAt,
      milestoneTitle: invoice.milestoneTitle,
      paymentTerms: invoice.paymentTerms,
      saveAs: invoice.saveAs,
      items: invoice.items?.map((item) => ({
        description: item.description,
        quantity: item.quantity,
        unitAmount: item.unitAmount,
        amount: item.amount,
        milestoneId: item.milestoneId,
      })),
    }),
  });
}

export function patchApiInvoice(
  workspaceId: string,
  invoiceId: string,
  patch: Partial<Invoice> & { paymentTerms?: string | null; items?: Invoice["items"] }
) {
  return apiFetch<Invoice>(
    `/api/workspaces/${workspaceId}/invoices/${invoiceId}`,
    {
      method: "PATCH",
      workspaceId,
      body: JSON.stringify(patch),
    }
  );
}

export function getApiInvoice(workspaceId: string, invoiceId: string) {
  return apiFetch<Invoice>(
    `/api/workspaces/${workspaceId}/invoices/${invoiceId}`,
    { workspaceId }
  );
}

export function sendApiInvoice(workspaceId: string, invoiceId: string) {
  return apiFetch<Invoice>(
    `/api/workspaces/${workspaceId}/invoices/${invoiceId}/send`,
    { method: "POST", workspaceId }
  );
}

export function createApiInvoiceCheckout(
  workspaceId: string,
  invoiceId: string
) {
  return apiFetch<{
    url: string;
    sessionId: string;
    amountDue: number;
    currency: string;
  }>(`/api/workspaces/${workspaceId}/invoices/${invoiceId}/checkout`, {
    method: "POST",
    workspaceId,
  });
}

export function listApiInvoicePayments(
  workspaceId: string,
  invoiceId: string
) {
  return apiFetch<import("@/lib/portal-types").InvoicePayment[]>(
    `/api/workspaces/${workspaceId}/invoices/${invoiceId}/payments`,
    { workspaceId }
  );
}

export function getApiStripeBillingStatus(workspaceId: string) {
  return apiFetch<{
    configured: boolean;
    webhookConfigured: boolean;
    publishableKeyPresent: boolean;
    provider: string;
  }>(`/api/workspaces/${workspaceId}/billing/stripe-status`, { workspaceId });
}

export function getApiCheckoutSessionStatus(
  workspaceId: string,
  sessionId: string
) {
  return apiFetch<{
    sessionId: string;
    paymentStatus: string | null;
    status: string | null;
    invoiceId: string | null;
    amountTotal: number | null;
    currency: string | null;
  }>(
    `/api/workspaces/${workspaceId}/billing/checkout-session?sessionId=${encodeURIComponent(sessionId)}`,
    { workspaceId }
  );
}

export type MarkEarningPaidBody = {
  providerReference: string;
  note?: string;
  paidAt?: string;
  payoutAccountId?: string;
  paymentAmount: number;
  paymentCurrency: string;
  paymentDate: string;
  proofStoragePath: string;
  proofFileName: string;
  proofMimeType: string;
  proofSizeBytes: number;
};

export function markApiEarningPaid(
  workspaceId: string,
  earningId: string,
  body: MarkEarningPaidBody
) {
  return apiFetch<{
    id: string;
    status: string;
    payoutStatus?: string;
    paidAt?: string;
    provider?: string;
    paymentProviderConfigured?: boolean;
  }>(`/api/workspaces/${workspaceId}/earnings/${earningId}/mark-paid`, {
    method: "POST",
    workspaceId,
    body: JSON.stringify(body),
  });
}

export function listApiMyPayoutAccounts(workspaceId: string) {
  return apiFetch<import("@/lib/portal-types").DeveloperPayoutAccount[]>(
    `/api/workspaces/${workspaceId}/me/payout-accounts`,
    { workspaceId }
  );
}

export function createApiPayoutAccount(
  workspaceId: string,
  body: {
    methodType: string;
    label?: string;
    accountTitle: string;
    bankName?: string | null;
    accountNumber: string;
    iban?: string | null;
    branchCode?: string | null;
    isPrimary?: boolean;
  }
) {
  return apiFetch<import("@/lib/portal-types").DeveloperPayoutAccount>(
    `/api/workspaces/${workspaceId}/me/payout-accounts`,
    { method: "POST", workspaceId, body: JSON.stringify(body) }
  );
}

export function patchApiPayoutAccount(
  workspaceId: string,
  accountId: string,
  body: Record<string, unknown>
) {
  return apiFetch<import("@/lib/portal-types").DeveloperPayoutAccount>(
    `/api/workspaces/${workspaceId}/me/payout-accounts/${accountId}`,
    { method: "PATCH", workspaceId, body: JSON.stringify(body) }
  );
}

export function deleteApiPayoutAccount(
  workspaceId: string,
  accountId: string
) {
  return apiFetch<{ id: string; deleted: boolean }>(
    `/api/workspaces/${workspaceId}/me/payout-accounts/${accountId}`,
    { method: "DELETE", workspaceId }
  );
}

export function listApiDeveloperPayoutAccounts(
  workspaceId: string,
  developerProfileId: string
) {
  return apiFetch<import("@/lib/portal-types").DeveloperPayoutAccount[]>(
    `/api/workspaces/${workspaceId}/developers/${developerProfileId}/payout-accounts`,
    { workspaceId }
  );
}

export function createApiPaymentProofUploadUrl(
  workspaceId: string,
  earningId: string,
  body: { fileName: string; contentType?: string; sizeBytes?: number }
) {
  return apiFetch<{
    signedUrl: string;
    path: string;
    storagePath: string;
    bucket: string;
    contentType: string;
    token?: string;
  }>(
    `/api/workspaces/${workspaceId}/earnings/${earningId}/payment-proof/upload-url`,
    { method: "POST", workspaceId, body: JSON.stringify(body) }
  );
}

export function fetchApiPaymentProofDownloadUrl(
  workspaceId: string,
  earningId: string
) {
  return apiFetch<{ url: string; fileName: string; expiresIn: number }>(
    `/api/workspaces/${workspaceId}/earnings/${earningId}/payment-proof/download-url`,
    { workspaceId }
  );
}

export function refreshApiPayoutEligibility(
  workspaceId: string,
  earningId?: string
) {
  return apiFetch<{ updatedCount: number; earningIds: string[] }>(
    `/api/workspaces/${workspaceId}/finance/payouts/refresh-eligibility`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(earningId ? { earningId } : {}),
    }
  );
}

export function placeApiPayoutHold(
  workspaceId: string,
  earningId: string,
  body: { reason: string; holdType?: string }
) {
  return apiFetch<{ holdId: string; earningId: string; payoutStatus: string }>(
    `/api/workspaces/${workspaceId}/earnings/${earningId}/holds`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body),
    }
  );
}

export function registerApiDeveloper(profile: DeveloperProfile) {
  return apiFetch<DeveloperProfile>("/api/developers/register", {
    method: "POST",
    body: JSON.stringify(profile),
  });
}

export function getApiDeveloper(developerId: string) {
  return apiFetch<DeveloperProfile>(`/api/developers/${developerId}`);
}

export function patchApiDeveloper(
  developerId: string,
  patch: Partial<DeveloperProfile> & { requestReview?: boolean }
) {
  return apiFetch<DeveloperProfile>(`/api/developers/${developerId}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export function setApiDeveloperStatus(
  workspaceId: string,
  developerId: string,
  status: DeveloperStatus,
  note?: string
) {
  return apiFetch<DeveloperProfile>(
    `/api/workspaces/${workspaceId}/developers/${developerId}/status`,
    {
      method: "PATCH",
      workspaceId,
      body: JSON.stringify({ status, note }),
    }
  );
}

export function setApiOpportunityStatus(
  workspaceId: string,
  id: string,
  status: OpportunityStatus
) {
  return patchApiOpportunity(workspaceId, id, { status });
}

export function updateApiQuotationStatus(
  workspaceId: string,
  id: string,
  status: QuotationStatus,
  extra?: { rejectionReason?: string; adminNotes?: string }
) {
  return patchApiQuotation(workspaceId, id, { status, ...extra });
}
