import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  getMilestoneLifecycle,
  type MilestoneLifecycle,
} from "@/lib/milestone-completion";
import type { Milestone, MilestoneStatus, SubmissionStatus } from "@/lib/types";

const milestoneStyles: Record<MilestoneStatus, string> = {
  upcoming: "bg-sky-50 text-sky-700 border-sky-200",
  in_progress: "bg-indigo-50 text-indigo-700 border-indigo-200",
  completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  missed: "bg-red-50 text-red-700 border-red-200",
};

const milestoneLabels: Record<MilestoneStatus, string> = {
  upcoming: "Upcoming",
  in_progress: "In Progress",
  completed: "Completed",
  missed: "Missed",
};

const submissionStyles: Record<SubmissionStatus, string> = {
  draft: "bg-slate-50 text-slate-700 border-slate-200",
  submitted: "bg-sky-50 text-sky-700 border-sky-200",
  in_review: "bg-amber-50 text-amber-800 border-amber-200",
  approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  rejected: "bg-red-50 text-red-700 border-red-200",
};

const submissionLabels: Record<SubmissionStatus, string> = {
  draft: "Draft",
  submitted: "Submitted",
  in_review: "In Review",
  approved: "Approved",
  rejected: "Rejected",
};

export function MilestoneStatusBadge({ status }: { status: MilestoneStatus }) {
  return (
    <Badge
      variant="outline"
      className={cn("rounded-md font-medium", milestoneStyles[status])}
    >
      {milestoneLabels[status]}
    </Badge>
  );
}

const lifecycleStyles: Record<MilestoneLifecycle["label"], string> = {
  DONE: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-400",
  Delivered: "bg-sky-500/10 text-sky-700 border-sky-500/30 dark:text-sky-400",
  "Awaiting payment":
    "bg-amber-500/10 text-amber-800 border-amber-500/30 dark:text-amber-400",
  "In progress":
    "bg-indigo-500/10 text-indigo-700 border-indigo-500/30 dark:text-indigo-400",
  Upcoming: "bg-muted text-muted-foreground border-border",
  Missed: "bg-red-500/10 text-red-700 border-red-500/30 dark:text-red-400",
};

/** Clear DONE / Paid / Delivered chips for managers. */
export function MilestoneLifecycleBadges({
  milestone,
  showStatus = false,
}: {
  milestone: Pick<
    Milestone,
    | "status"
    | "progress"
    | "deliveryApprovedAt"
    | "fundingStatus"
    | "clientPrice"
  >;
  showStatus?: boolean;
}) {
  const life = getMilestoneLifecycle(milestone);
  return (
    <div className="flex flex-wrap items-center gap-1">
      <Badge
        variant="outline"
        className={cn("rounded-md font-semibold", lifecycleStyles[life.label])}
      >
        {life.label}
      </Badge>
      {life.paid && life.label !== "DONE" ? (
        <Badge variant="secondary" className="rounded-md font-medium">
          Paid
        </Badge>
      ) : null}
      {life.delivered && life.label === "Awaiting payment" ? (
        <Badge variant="secondary" className="rounded-md font-medium">
          Delivered
        </Badge>
      ) : null}
      {showStatus && !life.done ? (
        <MilestoneStatusBadge status={milestone.status} />
      ) : null}
    </div>
  );
}

export function SubmissionStatusBadge({ status }: { status: SubmissionStatus }) {
  return (
    <Badge
      variant="outline"
      className={cn("rounded-md font-medium", submissionStyles[status])}
    >
      {submissionLabels[status]}
    </Badge>
  );
}

export { milestoneLabels, submissionLabels };
