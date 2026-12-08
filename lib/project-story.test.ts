import { describe, expect, it } from "vitest";
import { composeProjectStory } from "./project-story";
import type { ScopeVersion } from "@/lib/api/workspace-api";
import type { Milestone, Project, Task } from "@/lib/types";

const project = {
  id: "p1",
  name: "Demo",
  progress: 67,
  status: "active",
} as Project;

function version(
  partial: Partial<ScopeVersion> &
    Pick<ScopeVersion, "id" | "status" | "versionNumber" | "milestones">
): ScopeVersion {
  return {
    workspaceId: "ws",
    projectId: "p1",
    title: "Proposal",
    rawRequirements: "",
    objectives: "Ship UI",
    structuredScope: "",
    deliverables: [],
    paymentTerms: "",
    timelineSummary: "",
    currency: "USD",
    totalClientPrice: 2000,
    pricingSummary: {},
    createdByProfileId: null,
    sentAt: "2026-01-02T00:00:00Z",
    sentByProfileId: null,
    supersedesVersionId: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-02T00:00:00Z",
    ...partial,
  };
}

describe("composeProjectStory", () => {
  it("nests matched milestones under approved scopes with sprints and people", () => {
    const milestones: Milestone[] = [
      {
        id: "m1",
        projectId: "p1",
        title: "UI audit",
        description: "",
        dueDate: "2026-01-10",
        status: "completed",
        deliverables: [],
        progress: 100,
        sortOrder: 0,
        deliveryApprovedAt: "2026-01-11T00:00:00Z",
      },
      {
        id: "m2",
        projectId: "p1",
        title: "Implementation",
        description: "",
        dueDate: "2026-02-01",
        status: "in_progress",
        deliverables: [],
        progress: 40,
        sortOrder: 1,
      },
    ];
    const tasks: Task[] = [
      {
        id: "t1",
        title: "Audit screens",
        description: "",
        projectId: "p1",
        projectName: "Demo",
        status: "done",
        priority: "medium",
        startDate: "2026-01-01",
        dueDate: "2026-01-05",
        assigneeId: "d1",
        assigneeName: "Taha",
        parentId: null,
        dependsOn: [],
        milestoneId: "m1",
        sprintId: "s1",
        order: 1,
      } as Task,
    ];

    const story = composeProjectStory({
      project,
      versions: [
        version({
          id: "v1",
          versionNumber: 1,
          status: "approved",
          milestones: [
            {
              title: "UI audit",
              description: "",
              deliverables: [],
              acceptanceCriteria: "",
              estimatedDays: 5,
              clientPrice: 500,
              currency: "USD",
              dueDate: null,
              sortOrder: 0,
            },
          ],
          approval: {
            id: "a1",
            decision: "approved",
            approverProfileId: "c1",
            comment: "Go",
            decidedAt: "2026-01-03T00:00:00Z",
          },
        }),
        version({
          id: "v2",
          versionNumber: 2,
          status: "pending_client_review",
          milestones: [
            {
              title: "Implementation",
              description: "",
              deliverables: [],
              acceptanceCriteria: "",
              estimatedDays: 14,
              clientPrice: 1100,
              currency: "USD",
              dueDate: null,
              sortOrder: 0,
            },
          ],
        }),
      ],
      milestones,
      sprints: [
        {
          id: "s1",
          workspaceId: "ws",
          projectId: "p1",
          milestoneId: "m1",
          productionPlanBaselineId: "b1",
          name: "Audit sprint",
          description: "",
          sprintNumber: 1,
          startDate: "2026-01-01",
          endDate: "2026-01-07",
          status: "completed",
          planStatus: "approved",
          progress: 100,
          source: "manual",
          adminEdited: false,
          taskCount: 1,
          doneTaskCount: 1,
          createdAt: "2026-01-01T00:00:00Z",
          updatedAt: "2026-01-07T00:00:00Z",
        },
      ],
      tasks,
      assignments: [],
      workPackages: [],
      submissions: [],
    });

    expect(story.scopes).toHaveLength(2);
    expect(story.scopes[0].milestones[0]?.milestone.id).toBe("m1");
    expect(story.scopes[0].milestones[0]?.sprints[0]?.name).toBe("Audit sprint");
    expect(story.scopes[0].milestones[0]?.developers[0]?.name).toBe("Taha");
    expect(story.scopes[1].milestones[0]?.milestone.id).toBe("m2");
    expect(story.completion.scopesApproved).toBe(1);
    expect(story.timeline.some((e) => e.kind === "scope_approved")).toBe(true);
    expect(story.timeline.some((e) => e.kind === "sprint_done")).toBe(true);
  });
});
