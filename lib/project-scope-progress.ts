import type { ScopeVersion, ScopeVersionStatus } from "@/lib/api/workspace-api";
import type { Milestone } from "@/lib/types";

const ACTIVE_STATUSES: ScopeVersionStatus[] = [
  "draft",
  "pending_client_review",
  "changes_requested",
  "revised_resent",
];

export type ProjectScopeProgressSummary = {
  versions: ScopeVersion[];
  approved: ScopeVersion[];
  active: ScopeVersion | null;
  approvedCount: number;
  packageTotal: number;
  /** How far scope packages have been contracted (approved / packages). */
  scopePackagePct: number;
  milestonesCompleted: number;
  milestonesTotal: number;
  milestonePct: number;
  deliveryProgress: number;
  headline: string;
  detail: string;
};

function sortVersions(versions: ScopeVersion[]) {
  return [...versions].sort((a, b) => b.versionNumber - a.versionNumber);
}

export function summarizeProjectScopeProgress(input: {
  versions: ScopeVersion[];
  milestones: Milestone[];
  deliveryProgress: number;
  forClient?: boolean;
}): ProjectScopeProgressSummary {
  const forClient = Boolean(input.forClient);
  const versions = sortVersions(input.versions).filter((v) =>
    forClient ? v.status !== "draft" : true
  );
  const approved = versions.filter((v) => v.status === "approved");
  const active =
    versions.find((v) => ACTIVE_STATUSES.includes(v.status)) ?? null;

  const approvedCount = approved.length;
  const packageTotal = approvedCount + (active ? 1 : 0);
  const scopePackagePct =
    packageTotal === 0
      ? 0
      : Math.round((approvedCount / packageTotal) * 100);

  const milestonesTotal = input.milestones.length;
  const milestonesCompleted = input.milestones.filter(
    (m) => m.status === "completed" || m.progress >= 100
  ).length;
  const milestonePct =
    milestonesTotal === 0
      ? 0
      : Math.round((milestonesCompleted / milestonesTotal) * 100);

  const deliveryProgress = Math.max(
    0,
    Math.min(100, Math.round(Number(input.deliveryProgress) || 0))
  );

  const activeLabel = !active
    ? null
    : active.status === "pending_client_review" ||
        active.status === "revised_resent"
      ? forClient
        ? "new scope awaiting your review"
        : "new scope awaiting client review"
      : active.status === "changes_requested"
        ? "revision requested on latest scope"
        : active.status === "draft"
          ? "new scope draft in progress"
          : "active scope in flight";

  let headline: string;
  let detail: string;

  if (packageTotal === 0) {
    headline = "No scope packages yet";
    detail = forClient
      ? "When your agency shares a proposal, it will appear here as the first scope package."
      : "Create and send a proposal to start the first scope package for this project.";
  } else if (approvedCount === 0 && active) {
    headline = activeLabel
      ? `Scope package in flight · ${activeLabel}`
      : "Scope package in flight";
    detail = `${active.title || `v${active.versionNumber}`} · delivery ${deliveryProgress}% · milestones ${milestonesCompleted}/${milestonesTotal || 0}`;
  } else if (approvedCount > 0 && active) {
    headline = `${approvedCount} scope${approvedCount === 1 ? "" : "s"} completed · ${activeLabel ?? "next scope open"}`;
    detail = `Completed packages stay on record while new client scope additions continue. Delivery ${deliveryProgress}% · milestones ${milestonesCompleted}/${milestonesTotal || 0}`;
  } else {
    headline = `${approvedCount} scope${approvedCount === 1 ? "" : "s"} completed`;
    detail =
      deliveryProgress >= 100
        ? `All contracted scope packages are approved and delivery is complete (${deliveryProgress}%).`
        : `Contracted scopes are approved. Delivery ${deliveryProgress}% · milestones ${milestonesCompleted}/${milestonesTotal || 0}`;
  }

  return {
    versions,
    approved,
    active,
    approvedCount,
    packageTotal,
    scopePackagePct,
    milestonesCompleted,
    milestonesTotal,
    milestonePct,
    deliveryProgress,
    headline,
    detail,
  };
}

export function scopeStatusLabel(
  status: ScopeVersionStatus,
  forClient = false
): string {
  switch (status) {
    case "approved":
      return "Completed scope";
    case "superseded":
      return "Superseded";
    case "pending_client_review":
      return forClient ? "Awaiting your review" : "Pending client review";
    case "revised_resent":
      return forClient ? "Revised — review again" : "Revised & resent";
    case "changes_requested":
      return "Changes requested";
    case "draft":
      return "Draft";
    default:
      return status;
  }
}
