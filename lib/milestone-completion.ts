import type { Milestone } from "@/lib/types";

export type MilestoneLifecycle = {
  delivered: boolean;
  paid: boolean;
  done: boolean;
  label:
    | "DONE"
    | "Delivered"
    | "Awaiting payment"
    | "In progress"
    | "Upcoming"
    | "Missed";
};

/**
 * Manager-facing lifecycle for a milestone:
 * 1) Work finishes → Delivered
 * 2) Client payment lands → Paid
 * 3) Delivered + paid (or completed+delivery approved) → DONE
 */
export function getMilestoneLifecycle(
  milestone: Pick<
    Milestone,
    | "status"
    | "progress"
    | "deliveryApprovedAt"
    | "fundingStatus"
    | "clientPrice"
  >
): MilestoneLifecycle {
  if (milestone.status === "missed") {
    return {
      delivered: false,
      paid: false,
      done: false,
      label: "Missed",
    };
  }

  const hasPrice = Number(milestone.clientPrice ?? 0) > 0;
  const paid = milestone.fundingStatus === "funded" || !hasPrice;

  const delivered =
    Boolean(milestone.deliveryApprovedAt) ||
    milestone.status === "completed" ||
    milestone.progress >= 100;

  // DONE when delivered and (paid OR staff marked completed with delivery approval)
  const done =
    delivered &&
    (paid ||
      (Boolean(milestone.deliveryApprovedAt) &&
        milestone.status === "completed"));

  if (done) {
    return { delivered: true, paid, done: true, label: "DONE" };
  }
  if (delivered && hasPrice && !paid) {
    return {
      delivered: true,
      paid: false,
      done: false,
      label: "Awaiting payment",
    };
  }
  if (delivered) {
    return { delivered: true, paid, done: false, label: "Delivered" };
  }
  if (milestone.status === "in_progress" || milestone.progress > 0) {
    return {
      delivered: false,
      paid,
      done: false,
      label: "In progress",
    };
  }
  return {
    delivered: false,
    paid,
    done: false,
    label: "Upcoming",
  };
}

export function countMilestonesDone(milestones: Milestone[]) {
  return milestones.filter((m) => getMilestoneLifecycle(m).done).length;
}

export function allMilestonesDone(milestones: Milestone[]) {
  return (
    milestones.length > 0 &&
    milestones.every((m) => getMilestoneLifecycle(m).done)
  );
}
