import { describe, expect, it } from "vitest";
import { getMilestoneLifecycle } from "./milestone-completion";

describe("getMilestoneLifecycle", () => {
  it("marks DONE when delivered and funded", () => {
    const life = getMilestoneLifecycle({
      status: "completed",
      progress: 100,
      deliveryApprovedAt: "2026-01-01T00:00:00Z",
      fundingStatus: "funded",
      clientPrice: 500,
    });
    expect(life.done).toBe(true);
    expect(life.label).toBe("DONE");
  });

  it("awaits payment when delivered but not funded", () => {
    const life = getMilestoneLifecycle({
      status: "in_progress",
      progress: 100,
      deliveryApprovedAt: "2026-01-01T00:00:00Z",
      fundingStatus: "not_funded",
      clientPrice: 500,
    });
    expect(life.label).toBe("Awaiting payment");
    expect(life.done).toBe(false);
  });

  it("treats completed + delivery approved as DONE even before Stripe", () => {
    const life = getMilestoneLifecycle({
      status: "completed",
      progress: 100,
      deliveryApprovedAt: "2026-01-01T00:00:00Z",
      fundingStatus: "not_funded",
      clientPrice: 500,
    });
    expect(life.done).toBe(true);
    expect(life.label).toBe("DONE");
  });
});
