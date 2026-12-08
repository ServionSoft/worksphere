import type { ScopeVersion, ScopeVersionStatus } from "@/lib/api/workspace-api";
import { countMilestonesDone } from "./milestone-completion";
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
  const milestonesCompleted = countMilestonesDone(input.milestones);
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
    headline = "No client agreement yet";
    detail = forClient
      ? "When your agency sends a proposal, it will show up here."
      : "Send a proposal under Client agreement to get started.";
  } else if (approvedCount === 0 && active) {
    headline = activeLabel
      ? `Agreement in progress · ${activeLabel}`
      : "Agreement in progress";
    detail = `${active.title || `v${active.versionNumber}`} · delivery ${deliveryProgress}% · milestones ${milestonesCompleted}/${milestonesTotal || 0}`;
  } else if (approvedCount > 0 && active) {
    headline = `${approvedCount} agreement${approvedCount === 1 ? "" : "s"} done · ${activeLabel ?? "new addition open"}`;
    detail = `Finished agreements stay on record. New client requests open the next one. Delivery ${deliveryProgress}% · milestones ${milestonesCompleted}/${milestonesTotal || 0}`;
  } else {
    headline = `${approvedCount} agreement${approvedCount === 1 ? "" : "s"} done`;
    detail =
      deliveryProgress >= 100
        ? `Agreements approved and delivery is complete (${deliveryProgress}%).`
        : `Agreements approved. Delivery ${deliveryProgress}% · milestones ${milestonesCompleted}/${milestonesTotal || 0}`;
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
      return "Approved";
    case "superseded":
      return "Replaced";
    case "pending_client_review":
      return forClient ? "Waiting for you" : "Waiting for client";
    case "revised_resent":
      return forClient ? "Updated — review again" : "Updated for client";
    case "changes_requested":
      return "Client asked changes";
    case "draft":
      return "Draft";
    default:
      return status;
  }
}
