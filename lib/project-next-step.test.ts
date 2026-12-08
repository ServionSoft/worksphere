import { describe, expect, it } from "vitest";
import {
  buildProjectNextStep,
  findCurrentPhase,
} from "./project-next-step";
import type { Milestone, Project, Task } from "./types";

function baseProject(over: Partial<Project> = {}): Project {
  return {
    id: "p1",
    name: "Stormbuddy",
    description: "UI refresh",
    workspaceId: "w1",
    clientId: "c1",
    clientName: "Client",
    managerId: "u1",
    managerName: "PM",
    status: "active",
    priority: "high",
    progress: 40,
    startDate: "2026-01-01",
    dueDate: "2026-06-01",
    teamSize: 3,
    budget: 2000,
    spent: 400,
    currency: "USD",
    ...over,
  };
}

function milestone(over: Partial<Milestone> & Pick<Milestone, "id" | "title">): Milestone {
  return {
    projectId: "p1",
    description: "",
    dueDate: "2026-03-01",
    status: "upcoming",
    deliverables: [],
    progress: 0,
    sortOrder: 1,
    ...over,
  };
}

function task(over: Partial<Task> & Pick<Task, "id" | "title">): Task {
  return {
    description: "",
    projectId: "p1",
    projectName: "Stormbuddy",
    status: "todo",
    priority: "medium",
    startDate: "2026-01-01",
    dueDate: "2026-02-01",
    assigneeId: "",
    assigneeName: "",
    parentId: null,
    dependsOn: [],
    order: 1,
    ...over,
  };
}

describe("buildProjectNextStep scenarios", () => {
  it("completed project → next agreement", () => {
    const step = buildProjectNextStep({
      project: baseProject({ status: "completed", progress: 100 }),
      milestones: [],
      tasks: [],
      ndaPending: false,
    });
    expect(step.cta).toBe("Next agreement");
    expect(step.tone).toBe("emerald");
    expect(step.href).toContain("tab=agreement");
  });

  it("NDA pending beats empty milestones", () => {
    const step = buildProjectNextStep({
      project: baseProject(),
      milestones: [],
      tasks: [],
      ndaPending: true,
    });
    expect(step.title).toMatch(/NDA/i);
    expect(step.tone).toBe("amber");
    expect(step.href).toContain("agreement");
  });

  it("no milestones after approve → create milestones", () => {
    const step = buildProjectNextStep({
      project: baseProject(),
      milestones: [],
      tasks: [],
      ndaPending: false,
    });
    expect(step.cta).toBe("Milestones");
    expect(step.href).toContain("view=milestones");
    expect(step.tone).toBe("sky");
  });

  it("active in-progress phase → timeline", () => {
    const step = buildProjectNextStep({
      project: baseProject(),
      milestones: [
        milestone({
          id: "m1",
          title: "Design",
          status: "in_progress",
          progress: 42,
          sortOrder: 2,
        }),
      ],
      tasks: [task({ id: "t1", title: "Wireframes", milestoneId: "m1" })],
      ndaPending: false,
    });
    expect(step.title).toBe("Design");
    expect(step.href).toContain("view=timeline");
    expect(step.tone).toBe("sky");
  });

  it("awaiting payment → money", () => {
    const step = buildProjectNextStep({
      project: baseProject(),
      milestones: [
        milestone({
          id: "m1",
          title: "Planning",
          status: "in_progress",
          progress: 100,
          deliveryApprovedAt: "2026-02-01T00:00:00Z",
          fundingStatus: "not_funded",
          clientPrice: 500,
        }),
      ],
      tasks: [],
      ndaPending: false,
    });
    expect(step.href).toContain("tab=money");
    expect(step.tone).toBe("amber");
    expect(step.title).toContain("Planning");
  });

  it("all milestones DONE → agreement for next scope", () => {
    const step = buildProjectNextStep({
      project: baseProject({ progress: 100 }),
      milestones: [
        milestone({
          id: "m1",
          title: "Planning",
          status: "completed",
          progress: 100,
          deliveryApprovedAt: "2026-01-10T00:00:00Z",
          fundingStatus: "funded",
          clientPrice: 500,
        }),
      ],
      tasks: [],
      ndaPending: false,
    });
    expect(step.title).toMatch(/DONE/i);
    expect(step.tone).toBe("emerald");
  });

  it("open client approvals → approvals", () => {
    const step = buildProjectNextStep({
      project: baseProject(),
      milestones: [
        milestone({
          id: "m1",
          title: "Design",
          status: "upcoming",
          progress: 0,
        }),
      ],
      tasks: [
        task({
          id: "t1",
          title: "Review pack",
          requiresClientApproval: true,
          clientApprovalStatus: "pending",
        }),
      ],
      ndaPending: false,
    });
    expect(step.href).toContain("approvals");
    expect(step.tone).toBe("amber");
  });

  it("default → client agreement", () => {
    const step = buildProjectNextStep({
      project: baseProject(),
      milestones: [
        milestone({
          id: "m1",
          title: "Planning",
          status: "upcoming",
          progress: 0,
        }),
      ],
      tasks: [],
      ndaPending: false,
    });
    expect(step.href).toContain("agreement");
    expect(step.tone).toBe("neutral");
  });
});

describe("findCurrentPhase", () => {
  it("prefers in-progress over upcoming", () => {
    const current = findCurrentPhase([
      milestone({ id: "m1", title: "Planning", status: "completed", progress: 100, sortOrder: 1, deliveryApprovedAt: "2026-01-01", fundingStatus: "funded", clientPrice: 1 }),
      milestone({ id: "m2", title: "Design", status: "in_progress", progress: 20, sortOrder: 2 }),
      milestone({ id: "m3", title: "Dev", status: "upcoming", progress: 0, sortOrder: 3 }),
    ]);
    expect(current?.id).toBe("m2");
  });

  it("falls back to first incomplete", () => {
    const current = findCurrentPhase([
      milestone({ id: "m1", title: "Planning", status: "upcoming", progress: 0, sortOrder: 1 }),
      milestone({ id: "m2", title: "Design", status: "upcoming", progress: 0, sortOrder: 2 }),
    ]);
    expect(current?.id).toBe("m1");
  });

  it("returns null when empty", () => {
    expect(findCurrentPhase([])).toBeNull();
  });
});
