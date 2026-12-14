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

export type ScopeVersionStatus =
  | "draft"
  | "pending_client_review"
  | "changes_requested"
  | "revised_resent"
  | "approved"
  | "superseded";

export interface ScopeMilestoneItem {
  title: string;
  description: string;
  deliverables: string[];
  acceptanceCriteria: string;
  estimatedDays: number | null;
  dueDate: string | null;
  clientPrice: number;
  currency: string;
  sortOrder: number;
  developerBudget?: number;
  requiredSkills?: string[];
  risks?: string[];
}

export interface ScopeVersion {
  id: string;
  workspaceId: string;
  projectId: string;
  versionNumber: number;
  status: ScopeVersionStatus;
  title: string;
  rawRequirements: string;
  objectives: string;
  structuredScope: string;
  deliverables: string[];
  paymentTerms: string;
  timelineSummary: string;
  currency: string;
  totalClientPrice: number;
  milestones: ScopeMilestoneItem[];
  pricingSummary: Record<string, unknown>;
  createdByProfileId: string | null;
  sentAt: string | null;
  sentByProfileId: string | null;
  supersedesVersionId: string | null;
  createdAt: string;
  updatedAt: string;
  approval?: {
    id: string;
    decision: string;
    approverProfileId: string;
    comment: string;
    decidedAt: string;
  } | null;
  revisionRequests?: {
    id: string;
    comment: string;
    sectionRefs: unknown[];
    status: string;
    requestedByProfileId: string;
    createdAt: string;
  }[];
}

export function listApiScopeVersions(workspaceId: string, projectId: string) {
  return apiFetch<ScopeVersion[]>(
    `/api/workspaces/${workspaceId}/projects/${projectId}/scope-versions`,
    { workspaceId }
  );
}

export function getApiScopeVersion(workspaceId: string, versionId: string) {
  return apiFetch<ScopeVersion>(
    `/api/workspaces/${workspaceId}/scope-versions/${versionId}`,
    { workspaceId }
  );
}

export function createApiScopeVersion(
  workspaceId: string,
  projectId: string,
  body: Partial<{
    title: string;
    objectives: string;
    structuredScope: string;
    deliverables: string[];
    paymentTerms: string;
    timelineSummary: string;
    milestones: ScopeMilestoneItem[];
  }> = {}
) {
  return apiFetch<ScopeVersion>(
    `/api/workspaces/${workspaceId}/projects/${projectId}/scope-versions`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body),
    }
  );
}

export function patchApiScopeVersion(
  workspaceId: string,
  versionId: string,
  body: Partial<{
    title: string;
    objectives: string;
    structuredScope: string;
    deliverables: string[];
    paymentTerms: string;
    timelineSummary: string;
    currency: string;
    milestones: ScopeMilestoneItem[];
  }>
) {
  return apiFetch<ScopeVersion>(
    `/api/workspaces/${workspaceId}/scope-versions/${versionId}`,
    {
      method: "PATCH",
      workspaceId,
      body: JSON.stringify(body),
    }
  );
}

export function sendApiScopeVersion(workspaceId: string, versionId: string) {
  return apiFetch<ScopeVersion>(
    `/api/workspaces/${workspaceId}/scope-versions/${versionId}/send`,
    { method: "POST", workspaceId, body: "{}" }
  );
}

export function reviseApiScopeVersion(workspaceId: string, versionId: string) {
  return apiFetch<ScopeVersion>(
    `/api/workspaces/${workspaceId}/scope-versions/${versionId}/revise`,
    { method: "POST", workspaceId, body: "{}" }
  );
}

export function requestApiScopeChanges(
  workspaceId: string,
  versionId: string,
  comment: string,
  sectionRefs?: unknown[]
) {
  return apiFetch<ScopeVersion>(
    `/api/workspaces/${workspaceId}/scope-versions/${versionId}/request-changes`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify({ comment, sectionRefs }),
    }
  );
}

export function approveApiScopeVersion(
  workspaceId: string,
  versionId: string,
  comment?: string
) {
  return apiFetch<ScopeVersion>(
    `/api/workspaces/${workspaceId}/scope-versions/${versionId}/approve`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify({ comment }),
    }
  );
}

export function syncApiScopeMilestones(workspaceId: string, versionId: string) {
  return apiFetch<ScopeVersion>(
    `/api/workspaces/${workspaceId}/scope-versions/${versionId}/sync-milestones`,
    { method: "POST", workspaceId, body: "{}" }
  );
}

export interface ContractBaseline {
  id: string;
  workspaceId: string;
  projectId: string;
  scopeVersionId: string;
  baselineNumber: number;
  snapshot: Record<string, unknown>;
  totalClientPrice: number;
  currency: string;
  approvedByProfileId: string;
  approvedAt: string;
  scopeApprovalId: string | null;
  changeOrderId: string | null;
  createdAt: string;
}

export interface ProjectOnboarding {
  projectId: string;
  status: string;
  checklist: {
    baselineLinked: boolean;
    pmAssigned: boolean;
    budgetSynced: boolean;
    timelineConfirmed: boolean;
    kickoffNoted: boolean;
    ndaSigned: boolean;
  };
  readyAt: string | null;
  activeBaselineId: string | null;
  productionPlanBaselineId: string | null;
  productionReady: boolean;
  missingSteps: string[];
  adminOverrideActive?: boolean;
  adminOverride?: {
    id: string;
    authorizedAt: string;
    authorizedByName: string;
    reason: string;
  } | null;
}

export interface ProjectAdminOverride {
  id: string;
  workspaceId: string;
  projectId: string;
  authorizedByProfileId: string;
  authorizedByName: string;
  authorizedAt: string;
  reason: string;
  missingPrerequisites: Record<string, boolean>;
  active: boolean;
}

export interface ProjectAdminOverrideState {
  override: ProjectAdminOverride | null;
  productionAuthorized: boolean;
  missingPrerequisites: Record<string, boolean>;
  clientApprovalPending: boolean;
}

export interface LegalDocument {
  id: string;
  workspaceId: string;
  projectId: string;
  clientId: string;
  docType: string;
  title: string;
  bodyText: string;
  fileDocumentId: string | null;
  status: "draft" | "pending_client" | "signed" | "void" | string;
  createdByProfileId: string;
  sentAt: string | null;
  signedAt: string | null;
  signedByProfileId: string | null;
  signerName: string | null;
  signerEmail: string | null;
  signNote: string;
  voidedAt: string | null;
  voidReason: string;
  createdAt: string;
  updatedAt: string;
  projectName?: string;
}

export function listApiProjectLegalDocuments(
  workspaceId: string,
  projectId: string
) {
  return apiFetch<LegalDocument[]>(
    `/api/workspaces/${workspaceId}/projects/${projectId}/legal-documents`,
    { workspaceId }
  );
}

export function listApiWorkspaceLegalDocuments(
  workspaceId: string,
  status?: string
) {
  const q = status ? `?status=${encodeURIComponent(status)}` : "";
  return apiFetch<LegalDocument[]>(
    `/api/workspaces/${workspaceId}/legal-documents${q}`,
    { workspaceId }
  );
}

export function getApiLegalDocument(workspaceId: string, docId: string) {
  return apiFetch<LegalDocument>(
    `/api/workspaces/${workspaceId}/legal-documents/${docId}`,
    { workspaceId }
  );
}

export function createApiLegalDocument(
  workspaceId: string,
  projectId: string,
  body: {
    docType?: "nda";
    title: string;
    bodyText: string;
    fileDocumentId?: string | null;
    sendNow?: boolean;
  }
) {
  return apiFetch<LegalDocument>(
    `/api/workspaces/${workspaceId}/projects/${projectId}/legal-documents`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body),
    }
  );
}

export function sendApiLegalDocument(workspaceId: string, docId: string) {
  return apiFetch<LegalDocument>(
    `/api/workspaces/${workspaceId}/legal-documents/${docId}/send`,
    { method: "POST", workspaceId, body: "{}" }
  );
}

export function acceptApiLegalDocument(
  workspaceId: string,
  docId: string,
  body: {
    accepted: true;
    signerName?: string;
    signerEmail?: string;
    note?: string;
  }
) {
  return apiFetch<LegalDocument>(
    `/api/workspaces/${workspaceId}/legal-documents/${docId}/accept`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body),
    }
  );
}

export function voidApiLegalDocument(
  workspaceId: string,
  docId: string,
  reason?: string
) {
  return apiFetch<LegalDocument>(
    `/api/workspaces/${workspaceId}/legal-documents/${docId}/void`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify({ reason }),
    }
  );
}

export function getApiProjectBaseline(workspaceId: string, projectId: string) {
  return apiFetch<ContractBaseline>(
    `/api/workspaces/${workspaceId}/projects/${projectId}/baseline`,
    { workspaceId }
  );
}

export function listApiProjectBaselines(workspaceId: string, projectId: string) {
  return apiFetch<ContractBaseline[]>(
    `/api/workspaces/${workspaceId}/projects/${projectId}/baselines`,
    { workspaceId }
  );
}

export function getApiProjectOnboarding(workspaceId: string, projectId: string) {
  return apiFetch<ProjectOnboarding>(
    `/api/workspaces/${workspaceId}/projects/${projectId}/onboarding`,
    { workspaceId }
  );
}

export function patchApiProjectOnboarding(
  workspaceId: string,
  projectId: string,
  body: {
    checklist?: Partial<ProjectOnboarding["checklist"]>;
    markReady?: boolean;
  }
) {
  return apiFetch<ProjectOnboarding>(
    `/api/workspaces/${workspaceId}/projects/${projectId}/onboarding`,
    {
      method: "PATCH",
      workspaceId,
      body: JSON.stringify(body),
    }
  );
}

export function getApiProjectAdminOverride(
  workspaceId: string,
  projectId: string
) {
  return apiFetch<ProjectAdminOverrideState>(
    `/api/workspaces/${workspaceId}/projects/${projectId}/admin-override`,
    { workspaceId }
  );
}

export function postApiProjectAdminOverride(
  workspaceId: string,
  projectId: string,
  reason: string
) {
  return apiFetch<ProjectAdminOverride>(
    `/api/workspaces/${workspaceId}/projects/${projectId}/admin-override`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify({ reason }),
    }
  );
}

export interface Sprint {
  id: string;
  workspaceId: string;
  projectId: string;
  milestoneId: string;
  productionPlanBaselineId: string | null;
  name: string;
  description: string;
  sprintNumber: number;
  startDate: string | null;
  endDate: string | null;
  status: "planned" | "active" | "completed" | "cancelled" | string;
  planStatus: "suggested" | "approved" | "archived" | string;
  progress: number;
  source: string;
  adminEdited: boolean;
  taskCount: number;
  doneTaskCount: number;
  createdAt: string;
  updatedAt: string;
}

export function listApiProjectSprints(workspaceId: string, projectId: string) {
  return apiFetch<Sprint[]>(
    `/api/workspaces/${workspaceId}/projects/${projectId}/sprints`,
    { workspaceId }
  );
}

export function createApiSprint(
  workspaceId: string,
  projectId: string,
  body: {
    milestoneId: string;
    name: string;
    description?: string;
    sprintNumber?: number;
    startDate?: string | null;
    endDate?: string | null;
    status?: string;
  }
) {
  return apiFetch<Sprint>(
    `/api/workspaces/${workspaceId}/projects/${projectId}/sprints`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body),
    }
  );
}

export function patchApiSprint(
  workspaceId: string,
  sprintId: string,
  body: Partial<{
    milestoneId: string;
    name: string;
    description: string;
    sprintNumber: number;
    startDate: string | null;
    endDate: string | null;
    status: string;
    planStatus: string;
  }>
) {
  return apiFetch<Sprint>(
    `/api/workspaces/${workspaceId}/sprints/${sprintId}`,
    {
      method: "PATCH",
      workspaceId,
      body: JSON.stringify(body),
    }
  );
}

export function deleteApiSprint(workspaceId: string, sprintId: string) {
  return apiFetch<{ id: string; deleted: boolean }>(
    `/api/workspaces/${workspaceId}/sprints/${sprintId}`,
    { method: "DELETE", workspaceId }
  );
}

export function reorderApiSprints(
  workspaceId: string,
  projectId: string,
  orderedIds: string[]
) {
  return apiFetch<Sprint[]>(
    `/api/workspaces/${workspaceId}/sprints/reorder`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify({ projectId, orderedIds }),
    }
  );
}

export function moveApiTaskSprint(
  workspaceId: string,
  taskId: string,
  sprintId: string | null
) {
  return apiFetch<Task>(
    `/api/workspaces/${workspaceId}/tasks/${taskId}/move-sprint`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify({ sprintId }),
    }
  );
}

export function generateApiSprints(
  workspaceId: string,
  projectId: string,
  opts?: {
    mode?: "append" | "replace_suggested";
    persist?: boolean;
    milestoneId?: string;
  }
) {
  return apiFetch<{
    sprints: Sprint[];
    message: string;
    createdCount?: number;
    linkedExisting?: number;
    tasksLinked?: number;
  }>(`/api/workspaces/${workspaceId}/production-plan/generate-sprints`, {
    method: "POST",
    workspaceId,
    body: JSON.stringify({
      projectId,
      mode: opts?.mode ?? "append",
      persist: opts?.persist ?? true,
      milestoneId: opts?.milestoneId,
    }),
  });
}

export function approveApiSprints(
  workspaceId: string,
  projectId: string,
  sprintIds?: string[]
) {
  return apiFetch<Sprint[]>(
    `/api/workspaces/${workspaceId}/production-plan/approve-sprints`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify({ projectId, sprintIds }),
    }
  );
}

export interface ResourceDeveloperWorkload {
  openTasks: number;
  estimatedHours: number;
  upcomingDeadlines: number;
  overloaded: boolean;
  softLimits: { openTasks: number; estimatedHours: number };
}

export interface ResourceBoardDeveloper {
  developerProfileId: string;
  profileId: string;
  name: string;
  email: string;
  title: string;
  skills: string[];
  availability: string;
  experienceYears: number;
  status: string;
  workload: ResourceDeveloperWorkload;
  assignments: Array<{
    taskId: string;
    title: string;
    status: string;
    dueDate: string | null;
    estimatedHours: number | null;
    requiredSkills: string[];
    projectId: string;
    projectName: string;
    milestoneId: string | null;
    sprintId: string | null;
    sprintName: string | null;
    sprintNumber: number | null;
    assignmentNote: string;
  }>;
}

export interface ResourceBoard {
  workspaceId: string;
  projectId: string | null;
  sprintId: string | null;
  developers: ResourceBoardDeveloper[];
  unassignedTasks: Array<{
    taskId: string;
    title: string;
    status: string;
    dueDate: string | null;
    estimatedHours: number | null;
    requiredSkills: string[];
    milestoneId: string | null;
    milestoneTitle: string | null;
    sprintId: string | null;
    sprintName: string | null;
  }>;
  overloadedCount: number;
}

export interface AssigneeSuggestion {
  profileId: string;
  developerProfileId: string;
  name: string;
  skills: string[];
  availability: string;
  matchedSkills: string[];
  score: number;
  workload: ResourceDeveloperWorkload;
  reasons: string[];
  advisory: boolean;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function getApiResourceBoard(
  workspaceId: string,
  opts?: {
    projectId?: string;
    sprintId?: string;
    skill?: string;
    availability?: string;
  }
) {
  const params = new URLSearchParams();
  if (opts?.projectId && UUID_RE.test(opts.projectId)) {
    params.set("projectId", opts.projectId);
  }
  // Never send placeholder / partial values like "0" — PG uuid cast 500s.
  if (opts?.sprintId && UUID_RE.test(opts.sprintId)) {
    params.set("sprintId", opts.sprintId);
  }
  if (opts?.skill) params.set("skill", opts.skill);
  if (opts?.availability) params.set("availability", opts.availability);
  const q = params.toString();
  const path = opts?.projectId
    ? `/api/workspaces/${workspaceId}/projects/${opts.projectId}/resource-board${q ? `?${q}` : ""}`
    : `/api/workspaces/${workspaceId}/resource-board${q ? `?${q}` : ""}`;
  return apiFetch<ResourceBoard>(path, { workspaceId });
}

export function getApiAssigneeSuggestions(
  workspaceId: string,
  taskId: string,
  limit = 5
) {
  return apiFetch<{
    taskId: string;
    requiredSkills: string[];
    suggestions: AssigneeSuggestion[];
    message: string;
  }>(
    `/api/workspaces/${workspaceId}/tasks/${taskId}/assignee-suggestions?limit=${limit}`,
    { workspaceId }
  );
}

export function assignApiTask(
  workspaceId: string,
  taskId: string,
  body: {
    assigneeProfileId: string;
    note?: string;
    resolveConflict?: "override" | "release_marketplace";
  }
) {
  return apiFetch<Task>(
    `/api/workspaces/${workspaceId}/tasks/${taskId}/assign`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body),
    }
  );
}

export function unassignApiTask(
  workspaceId: string,
  taskId: string,
  note?: string
) {
  return apiFetch<Task>(
    `/api/workspaces/${workspaceId}/tasks/${taskId}/unassign`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify({ note }),
    }
  );
}

export function getApiAssignmentHistory(workspaceId: string, taskId: string) {
  return apiFetch<
    Array<{
      id: string;
      taskId: string;
      eventType: string;
      fromName: string | null;
      toName: string | null;
      actorName: string;
      note: string;
      createdAt: string;
    }>
  >(`/api/workspaces/${workspaceId}/tasks/${taskId}/assignment-history`, {
    workspaceId,
  });
}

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

export function deleteApiClient(workspaceId: string, clientId: string) {
  return apiFetch<{ id: string; deleted: boolean }>(
    `/api/workspaces/${workspaceId}/clients/${clientId}`,
    {
      method: "DELETE",
      workspaceId,
    }
  );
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
      sprintId: task.sprintId,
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
      progress: patch.progress,
      assigneeProfileId: patch.assigneeId,
      parentId: patch.parentId,
      milestoneId: patch.milestoneId,
      sprintId: patch.sprintId,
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

export function generateApiProposal(
  workspaceId: string,
  projectId: string,
  opts?: {
    scopeVersionId?: string;
    persist?: boolean;
    mode?: "fill_empty" | "replace_all";
  }
) {
  return apiFetch<{
    provider: string;
    model: string;
    mode: "fill_empty" | "replace_all";
    package: {
      title: string;
      objectives: string;
      structuredScope: string;
      deliverables: string[];
      acceptanceCriteriaSummary: string;
      paymentTerms: string;
      timelineSummary: string;
      milestones: ScopeMilestoneItem[];
      assumptions: string[];
      missingInformation: string[];
      warnings: string[];
    };
    pricingSummary: Record<string, unknown>;
    scopeVersion: ScopeVersion | null;
    productionPlanTouched: false;
  }>("/api/ai/proposals/generate", {
    method: "POST",
    body: JSON.stringify({
      workspaceId,
      projectId,
      scopeVersionId: opts?.scopeVersionId,
      persist: opts?.persist !== false,
      mode: opts?.mode ?? "replace_all",
    }),
  });
}

export function fetchAiStatus() {
  return apiFetch<{
    milestoneGeneration: "available" | "unavailable";
    taskGeneration?: "available" | "unavailable";
    proposalGeneration?: "available" | "unavailable";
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
  if (query?.milestoneId?.trim())
    params.set("milestoneId", query.milestoneId.trim());
  if (query?.developerId?.trim())
    params.set("developerId", query.developerId.trim());
  if (query?.moderationStatus?.trim())
    params.set("moderationStatus", query.moderationStatus.trim());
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

export type DocumentTemplateRow = {
  id: string;
  workspaceId: string | null;
  typeCode: string;
  category: string;
  name: string;
  description: string;
  status: string;
  isSystem: boolean;
  isDefault: boolean;
  currentVersionId: string | null;
  ownershipMode: string;
  linkedSourceKind: string | null;
  createdAt: string;
  updatedAt: string;
};

export type DocumentTemplateSection = {
  key: string;
  title: string;
  required?: boolean;
  help?: string;
  fieldType?: string;
};

export type DocumentTemplateVersionRow = {
  id: string;
  templateId: string;
  versionNumber: number;
  status: string;
  schemaJson: {
    sections?: DocumentTemplateSection[];
    [key: string]: unknown;
  };
  defaultContentJson: Record<string, unknown>;
  aiSystemPrompt: string;
  changeSummary: string;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type DocumentTemplateDetail = DocumentTemplateRow & {
  versions: DocumentTemplateVersionRow[];
};

export type DocumentWorkspaceItem = {
  id: string;
  workspaceId: string;
  projectId: string;
  lifecycleStage: string;
  typeCode: string;
  title: string;
  status: string;
  versionLabel: string;
  sourceKind: string;
  sourceId: string;
  managedDocumentId: string | null;
  visibility: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  href: string;
};

export type DocumentWorkspaceResponse = {
  projectId: string;
  role: string | null | undefined;
  grouped: Array<{
    stage: string;
    label: string;
    items: DocumentWorkspaceItem[];
  }>;
  items: DocumentWorkspaceItem[];
  recommendations: Array<{
    typeCode: string;
    level: string;
    name: string;
    ownershipMode: string;
    present: boolean;
  }>;
};

export type ManagedDocumentVersionSummary = {
  id: string;
  versionNumber: number;
  status: string;
  createdAt: string;
  sentAt: string | null;
  approvedAt: string | null;
  source: string;
  /** Present when API includes full version payload */
  contentJson?: Record<string, unknown>;
  pdfDocumentId?: string | null;
};

export type ManagedDocumentCurrentVersion = {
  id: string;
  versionNumber: number;
  status: string;
  contentJson: Record<string, unknown>;
  source?: string;
  aiContextSnapshot?: unknown;
  aiAssumptions?: string[];
  adminEditedSections?: string[];
  pdfDocumentId?: string | null;
  docxDocumentId?: string | null;
  clientMessage?: string | null;
  reviewInstructions?: string | null;
  requiresClientApproval?: boolean;
  sentByProfileId?: string | null;
  sentAt?: string | null;
  approvedAt?: string | null;
  approvedByProfileId?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

export type ManagedDocumentRow = {
  id: string;
  workspaceId: string;
  projectId: string;
  clientId: string;
  typeCode: string;
  title: string;
  referenceCode: string;
  status: string;
  lifecycleStage: string;
  templateId: string | null;
  templateVersionId: string;
  currentVersionId: string | null;
  requiresClientReview: boolean;
  requiresSignature: boolean;
  visibility: string;
  createdByProfileId: string;
  createdAt: string;
  updatedAt: string;
  currentVersion?: ManagedDocumentCurrentVersion;
  versions?: ManagedDocumentVersionSummary[];
};

export type ManagedDocumentReviewEvent = {
  id: string;
  documentId: string;
  versionId: string;
  eventKind: string;
  actorProfileId: string | null;
  actorName: string | null;
  actorRole: string | null;
  message: string | null;
  changeCategory: string | null;
  affectedSections: string[];
  isInternal: boolean;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export type ClientManagedDocumentSummary = {
  id: string;
  title: string;
  typeCode: string;
  status: string;
  projectId: string;
  projectName: string;
  visibility: string;
  requiresClientReview: boolean;
  versionId: string;
  versionNumber: number;
  versionStatus: string;
  sentAt: string | null;
  approvedAt: string | null;
  pdfDocumentId: string | null;
  clientMessage: string | null;
  reviewInstructions: string | null;
  requiresClientApproval: boolean;
  reviewRequired: boolean;
};

export type ClientManagedDocumentDetail = ClientManagedDocumentSummary & {
  contentJson: Record<string, unknown>;
  currentVersion: {
    id: string;
    versionNumber: number;
    status: string;
    contentJson: Record<string, unknown>;
    sentAt?: string | null;
    approvedAt?: string | null;
    pdfDocumentId?: string | null;
    clientMessage?: string | null;
    reviewInstructions?: string | null;
    requiresClientApproval?: boolean;
  } | null;
  events: ManagedDocumentReviewEvent[];
};

export type AiDocumentContextPreview = {
  typeCode: string;
  documentTypeName: string;
  template: {
    templateId: string | null;
    templateVersionId: string | null;
    versionNumber: number | null;
    name: string | null;
  };
  usedContextKeys: string[];
  summary: {
    projectName: string;
    clientName: string | null;
    industry: string | null;
    hasApprovedScope: boolean;
    hasApprovedBaseline: boolean;
    approvedMilestoneCount: number;
    relatedManagedDocCount: number;
    changeOrderCount: number;
    hasTechnologyInfo: boolean;
  };
  missingInformation: string[];
  notes: string[];
};

export type AiDocumentGenerationMeta = {
  usedContext: string[];
  missingInformation: string[];
  assumptions: string[];
  contradictions: string[];
  warnings: string[];
  preservedAdminSections?: string[];
  regeneratedSections?: string[];
  skippedAdminSections?: string[];
  model?: string;
  generatedAt?: string;
};

export type AiDocumentGenerateResult = {
  provider: string;
  preview: AiDocumentContextPreview;
  generationMeta: AiDocumentGenerationMeta;
  content: Record<
    string,
    {
      body: string;
      tables?: unknown[];
      source?: string;
      adminEdited?: boolean;
      lastGeneratedAt?: string | null;
    }
  >;
  document: ManagedDocumentRow | null;
};

export function listApiDocumentTemplates(
  workspaceId: string,
  opts?: { category?: string; status?: string; typeCode?: string }
) {
  const q = new URLSearchParams();
  if (opts?.category) q.set("category", opts.category);
  if (opts?.status) q.set("status", opts.status);
  if (opts?.typeCode) q.set("typeCode", opts.typeCode);
  const qs = q.toString();
  return apiFetch<DocumentTemplateRow[]>(
    `/api/workspaces/${workspaceId}/document-templates${qs ? `?${qs}` : ""}`,
    { workspaceId }
  );
}

export function getApiDocumentTemplate(
  workspaceId: string,
  templateId: string
) {
  return apiFetch<DocumentTemplateDetail>(
    `/api/workspaces/${workspaceId}/document-templates/${templateId}`,
    { workspaceId }
  );
}

export function previewApiDocumentTemplatePdf(
  workspaceId: string,
  templateId: string
) {
  return apiFetch<ManagedPdfExportResult>(
    `/api/workspaces/${workspaceId}/document-templates/${templateId}/preview-pdf`,
    { method: "POST", workspaceId, body: "{}" }
  );
}

export function seedApiSystemDocumentTemplates(workspaceId: string) {
  return apiFetch<{ seededCount: number }>(
    `/api/workspaces/${workspaceId}/document-templates/seed-system`,
    { method: "POST", workspaceId, body: "{}" }
  );
}

export function duplicateApiDocumentTemplate(
  workspaceId: string,
  templateId: string
) {
  return apiFetch<DocumentTemplateRow>(
    `/api/workspaces/${workspaceId}/document-templates/${templateId}/duplicate`,
    { method: "POST", workspaceId, body: "{}" }
  );
}

export function patchApiDocumentTemplate(
  workspaceId: string,
  templateId: string,
  body: { name?: string; description?: string; status?: string; isDefault?: boolean }
) {
  return apiFetch<DocumentTemplateRow>(
    `/api/workspaces/${workspaceId}/document-templates/${templateId}`,
    {
      method: "PATCH",
      workspaceId,
      body: JSON.stringify(body),
    }
  );
}

export function getApiProjectDocumentWorkspace(
  workspaceId: string,
  projectId: string
) {
  return apiFetch<DocumentWorkspaceResponse>(
    `/api/workspaces/${workspaceId}/projects/${projectId}/document-workspace`,
    { workspaceId }
  );
}

export function rebuildApiProjectDocumentRegistry(
  workspaceId: string,
  projectId: string
) {
  return apiFetch<DocumentWorkspaceResponse>(
    `/api/workspaces/${workspaceId}/projects/${projectId}/document-workspace/rebuild`,
    { method: "POST", workspaceId, body: "{}" }
  );
}

export function createApiManagedDocument(
  workspaceId: string,
  projectId: string,
  body: {
    typeCode: string;
    title: string;
    templateId?: string;
    visibility?: "internal" | "client" | "developer";
  }
) {
  return apiFetch<ManagedDocumentRow>(
    `/api/workspaces/${workspaceId}/projects/${projectId}/managed-documents`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body),
    }
  );
}

export function getApiManagedDocument(workspaceId: string, documentId: string) {
  return apiFetch<ManagedDocumentRow>(
    `/api/workspaces/${workspaceId}/managed-documents/${documentId}`,
    { workspaceId }
  );
}

export function saveApiManagedDocumentVersion(
  workspaceId: string,
  documentId: string,
  body: {
    contentJson: Record<string, unknown>;
    createNewVersion?: boolean;
    adminEditedSections?: string[];
  }
) {
  return apiFetch<{ id: string; versionNumber: number; status: string }>(
    `/api/workspaces/${workspaceId}/managed-documents/${documentId}/versions`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body),
    }
  );
}

export function getApiAiDocumentTypes(workspaceId: string) {
  return apiFetch<{
    generatable: string[];
    linkedRedirects: Array<{
      typeCode: string;
      hrefHint: string | null;
      message: string;
    }>;
    openai: "available" | "unavailable";
  }>(`/api/workspaces/${workspaceId}/ai-document-types`, { workspaceId });
}

export function getApiManagedDocumentAiContext(
  workspaceId: string,
  projectId: string,
  typeCode: string,
  templateVersionId?: string
) {
  const q = new URLSearchParams({ typeCode });
  if (templateVersionId) q.set("templateVersionId", templateVersionId);
  return apiFetch<AiDocumentContextPreview>(
    `/api/workspaces/${workspaceId}/projects/${projectId}/managed-documents/ai-context?${q}`,
    { workspaceId }
  );
}

export function generateApiManagedDocumentAi(
  workspaceId: string,
  projectId: string,
  body: {
    typeCode: string;
    title?: string;
    templateVersionId?: string;
    additionalInstructions?: string;
    sectionKeys?: string[];
    documentId?: string;
    replaceAdminEdited?: boolean;
  }
) {
  return apiFetch<AiDocumentGenerateResult>(
    `/api/workspaces/${workspaceId}/projects/${projectId}/managed-documents/ai-generate`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body),
    }
  );
}

export function regenerateApiManagedDocumentSections(
  workspaceId: string,
  documentId: string,
  versionId: string,
  body: {
    sectionKeys: string[];
    additionalInstructions?: string;
    replaceAdminEdited?: boolean;
  }
) {
  return apiFetch<AiDocumentGenerateResult>(
    `/api/workspaces/${workspaceId}/managed-documents/${documentId}/versions/${versionId}/ai-regenerate-sections`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body),
    }
  );
}

export type ManagedPdfExportResult = {
  persisted: boolean;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  base64?: string;
  documentId?: string;
  storagePath?: string;
  versionId?: string;
  managedDocumentId?: string;
  meta?: {
    title: string;
    isDraft: boolean;
    versionNumber: number;
  };
};

export function exportApiManagedDocumentPdf(
  workspaceId: string,
  documentId: string,
  body?: { versionId?: string; persist?: boolean }
) {
  return apiFetch<ManagedPdfExportResult>(
    `/api/workspaces/${workspaceId}/managed-documents/${documentId}/export-pdf`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body ?? {}),
    }
  );
}

export function downloadApiManagedDocumentVersionPdf(
  workspaceId: string,
  documentId: string,
  versionId: string
) {
  return apiFetch<{
    url: string;
    name: string;
    kind: string;
    versionId: string;
    versionNumber: number;
    pdfDocumentId: string;
  }>(
    `/api/workspaces/${workspaceId}/managed-documents/${documentId}/versions/${versionId}/pdf`,
    { workspaceId }
  );
}

export function sendApiManagedDocumentInternal(
  workspaceId: string,
  documentId: string,
  versionId: string,
  body?: { notes?: string; reviewerProfileId?: string }
) {
  return apiFetch<ManagedDocumentRow>(
    `/api/workspaces/${workspaceId}/managed-documents/${documentId}/versions/${versionId}/send-internal`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body ?? {}),
    }
  );
}

export function requestApiManagedDocumentInternalChanges(
  workspaceId: string,
  documentId: string,
  versionId: string,
  body: { notes: string }
) {
  return apiFetch<ManagedDocumentRow>(
    `/api/workspaces/${workspaceId}/managed-documents/${documentId}/versions/${versionId}/request-internal-changes`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body),
    }
  );
}

export function markApiManagedDocumentReadyToSend(
  workspaceId: string,
  documentId: string,
  versionId: string,
  body?: { notes?: string }
) {
  return apiFetch<ManagedDocumentRow>(
    `/api/workspaces/${workspaceId}/managed-documents/${documentId}/versions/${versionId}/mark-ready-to-send`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body ?? {}),
    }
  );
}

export function sendApiManagedDocumentClient(
  workspaceId: string,
  documentId: string,
  versionId: string,
  body?: {
    message?: string;
    reviewInstructions?: string;
    requiresClientApproval?: boolean;
  }
) {
  return apiFetch<ManagedDocumentRow>(
    `/api/workspaces/${workspaceId}/managed-documents/${documentId}/versions/${versionId}/send-client`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body ?? {}),
    }
  );
}

export function requestApiManagedDocumentChanges(
  workspaceId: string,
  documentId: string,
  versionId: string,
  body: {
    message: string;
    affectedSections?: string[];
    category?:
      | "content"
      | "scope"
      | "technical"
      | "commercial"
      | "formatting"
      | "other";
  }
) {
  return apiFetch<ManagedDocumentRow>(
    `/api/workspaces/${workspaceId}/managed-documents/${documentId}/versions/${versionId}/request-changes`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body),
    }
  );
}

export function approveApiManagedDocumentVersion(
  workspaceId: string,
  documentId: string,
  versionId: string,
  body: { comment?: string; confirm: true }
) {
  return apiFetch<ManagedDocumentRow>(
    `/api/workspaces/${workspaceId}/managed-documents/${documentId}/versions/${versionId}/approve`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body),
    }
  );
}

export function listApiManagedDocumentReviewEvents(
  workspaceId: string,
  documentId: string
) {
  return apiFetch<ManagedDocumentReviewEvent[]>(
    `/api/workspaces/${workspaceId}/managed-documents/${documentId}/review-events`,
    { workspaceId }
  );
}

export function listApiClientManagedDocuments(workspaceId: string) {
  return apiFetch<ClientManagedDocumentSummary[]>(
    `/api/workspaces/${workspaceId}/client/managed-documents`,
    { workspaceId }
  );
}

export function getApiClientManagedDocument(
  workspaceId: string,
  documentId: string
) {
  return apiFetch<ClientManagedDocumentDetail>(
    `/api/workspaces/${workspaceId}/client/managed-documents/${documentId}`,
    { workspaceId }
  );
}

export type DeveloperManagedDocumentSummary = {
  id: string;
  title: string;
  typeCode: string;
  status: string;
  projectId: string;
  projectName: string;
  visibility: string;
  versionId: string;
  versionNumber: number;
  versionStatus: string;
  updatedAt: string;
  pdfDocumentId: string | null;
};

export function listApiDeveloperManagedDocuments(workspaceId: string) {
  return apiFetch<DeveloperManagedDocumentSummary[]>(
    `/api/workspaces/${workspaceId}/developer/managed-documents`,
    { workspaceId }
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

export function fetchApiWorkPackages(
  workspaceId: string,
  filters?: { projectId?: string; status?: string }
) {
  const qs = new URLSearchParams();
  if (filters?.projectId) qs.set("projectId", filters.projectId);
  if (filters?.status) qs.set("status", filters.status);
  const q = qs.toString();
  return apiFetch<import("@/lib/work-package-types").MarketplaceWorkPackage[]>(
    `/api/workspaces/${workspaceId}/work-packages${q ? `?${q}` : ""}`,
    { workspaceId }
  );
}

export function fetchApiWorkPackage(workspaceId: string, packageId: string) {
  return apiFetch<import("@/lib/work-package-types").MarketplaceWorkPackage>(
    `/api/workspaces/${workspaceId}/work-packages/${packageId}`,
    { workspaceId }
  );
}

export function createApiWorkPackage(
  workspaceId: string,
  body: {
    projectId: string;
    milestoneId: string;
    sprintId?: string | null;
    packageType: "sprint" | "sprint_tasks" | "milestone_tasks";
    title: string;
    description?: string;
    scopeText?: string;
    deliverables?: string[];
    acceptanceCriteria?: string;
    requiredSkills?: string[];
    estimatedHours?: number | null;
    estimatedDays?: number | null;
    deadline?: string | null;
    developerBudget?: number;
    currency?: string;
    taskIds: string[];
  }
) {
  return apiFetch<import("@/lib/work-package-types").MarketplaceWorkPackage>(
    `/api/workspaces/${workspaceId}/work-packages`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body),
    }
  );
}

export function patchApiWorkPackage(
  workspaceId: string,
  packageId: string,
  body: Record<string, unknown>
) {
  return apiFetch<import("@/lib/work-package-types").MarketplaceWorkPackage>(
    `/api/workspaces/${workspaceId}/work-packages/${packageId}`,
    {
      method: "PATCH",
      workspaceId,
      body: JSON.stringify(body),
    }
  );
}

export function fetchApiWorkPackagePublishPreview(
  workspaceId: string,
  packageId: string
) {
  return apiFetch<import("@/lib/work-package-types").WorkPackagePublishPreview>(
    `/api/workspaces/${workspaceId}/work-packages/${packageId}/publish-preview`,
    { workspaceId }
  );
}

export function transitionApiWorkPackage(
  workspaceId: string,
  packageId: string,
  body: {
    action:
      | "submit_for_review"
      | "publish"
      | "close"
      | "cancel"
      | "release_internal"
      | "complete";
    reason?: string;
    releaseInternalAssignments?: boolean;
  }
) {
  return apiFetch<import("@/lib/work-package-types").MarketplaceWorkPackage>(
    `/api/workspaces/${workspaceId}/work-packages/${packageId}/transitions`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify(body),
    }
  );
}

export function awardApiWorkPackage(
  workspaceId: string,
  packageId: string,
  quotationId: string
) {
  return apiFetch<unknown>(
    `/api/workspaces/${workspaceId}/work-packages/${packageId}/award`,
    {
      method: "POST",
      workspaceId,
      body: JSON.stringify({ quotationId }),
    }
  );
}
