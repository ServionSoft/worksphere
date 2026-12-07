import { describe, expect, it } from "vitest";
import { summarizeProjectScopeProgress } from "./project-scope-progress";
import type { ScopeVersion } from "@/lib/api/workspace-api";
import type { Milestone } from "@/lib/types";

function version(
  partial: Partial<ScopeVersion> & Pick<ScopeVersion, "id" | "status" | "versionNumber">
): ScopeVersion {
  return {
    workspaceId: "ws",
    projectId: "p1",
    title: partial.title || `Proposal v${partial.versionNumber}`,
    rawRequirements: "",
    objectives: "",
    structuredScope: "",
    deliverables: [],
    paymentTerms: "",
    timelineSummary: "",
    currency: "USD",
    totalClientPrice: 1000,
    milestones: [],
    pricingSummary: {},
    createdByProfileId: null,
    sentAt: null,
    sentByProfileId: null,
    supersedesVersionId: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    ...partial,
  };
}

const milestones: Milestone[] = [
  {
    id: "m1",
    projectId: "p1",
    title: "A",
    description: "",
    dueDate: "2026-01-10",
    status: "completed",
    deliverables: [],
    progress: 100,
  },
  {
    id: "m2",
    projectId: "p1",
    title: "B",
    description: "",
    dueDate: "2026-01-20",
    status: "in_progress",
    deliverables: [],
    progress: 40,
  },
];

describe("summarizeProjectScopeProgress", () => {
  it("shows completed scopes plus active addition", () => {
    const summary = summarizeProjectScopeProgress({
      versions: [
        version({ id: "1", versionNumber: 1, status: "approved", title: "Phase 1" }),
        version({
          id: "2",
          versionNumber: 2,
          status: "pending_client_review",
          title: "Phase 2 addition",
        }),
      ],
      milestones,
      deliveryProgress: 90,
    });

    expect(summary.approvedCount).toBe(1);
    expect(summary.packageTotal).toBe(2);
    expect(summary.scopePackagePct).toBe(50);
    expect(summary.milestonesCompleted).toBe(1);
    expect(summary.deliveryProgress).toBe(90);
    expect(summary.headline).toContain("1 scope completed");
    expect(summary.headline).toContain("awaiting client review");
  });

  it("hides draft packages from client view", () => {
    const summary = summarizeProjectScopeProgress({
      versions: [
        version({ id: "1", versionNumber: 1, status: "approved" }),
        version({ id: "2", versionNumber: 2, status: "draft" }),
      ],
      milestones: [],
      deliveryProgress: 100,
      forClient: true,
    });

    expect(summary.packageTotal).toBe(1);
    expect(summary.active).toBeNull();
    expect(summary.headline).toContain("1 scope completed");
  });
});
