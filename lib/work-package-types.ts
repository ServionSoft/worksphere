export type WorkPackageType = "sprint" | "sprint_tasks" | "milestone_tasks";

export type WorkPackageStatus =
  | "draft"
  | "ready_for_review"
  | "published"
  | "awarded"
  | "awaiting_acceptance"
  | "active"
  | "submitted"
  | "completed"
  | "cancelled"
  | "closed"
  | "declined"
  | "expired"
  | "released";

export type MarketplaceWorkPackage = {
  id: string;
  workspaceId: string;
  projectId: string;
  milestoneId: string;
  sprintId: string | null;
  packageType: WorkPackageType | string;
  title: string;
  description: string;
  scopeText: string;
  deliverables: string[];
  acceptanceCriteria: string;
  requiredSkills: string[];
  estimatedHours: number | null;
  estimatedDays: number | null;
  deadline: string | null;
  developerBudget: number;
  currency: string;
  status: WorkPackageStatus | string;
  packageVersion: number;
  opportunityId: string | null;
  assignmentId: string | null;
  awardedQuotationId: string | null;
  awardedDeveloperCost: number | null;
  awardedScopeLocked: boolean;
  taskIds: string[];
  createdByProfileId?: string;
  publishedAt: string | null;
  awardedAt: string | null;
  acceptedAt: string | null;
  completedAt: string | null;
  cancelReason?: string;
  createdAt: string;
  updatedAt: string;
};

export type WorkPackagePublishPreview = {
  package: MarketplaceWorkPackage;
  internalAssignmentConflicts: Array<{
    taskId: string;
    assigneeProfileId: string;
    assigneeName?: string;
  }>;
  marketplaceConflicts: Array<{
    assignmentId: string;
    workPackageId: string | null;
  }>;
  canPublishWithoutRelease: boolean;
  requiresReleaseConfirmation: boolean;
};
