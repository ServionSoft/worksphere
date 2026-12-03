/** Pure helpers for client proposal decide / change-request UX (regression-tested). */

export const CHANGE_CATEGORIES = [
  {
    id: "scope" as const,
    label: "Scope / deliverables",
    hint: "What's missing or wrong",
  },
  {
    id: "milestones" as const,
    label: "Milestones",
    hint: "Phases, order, acceptance",
  },
  {
    id: "pricing" as const,
    label: "Pricing",
    hint: "Totals or milestone amounts",
  },
  {
    id: "timeline" as const,
    label: "Timeline",
    hint: "Dates or duration",
  },
  {
    id: "payment" as const,
    label: "Payment terms",
    hint: "Schedule or deposits",
  },
  {
    id: "other" as const,
    label: "Other",
    hint: "Anything else",
  },
];

export type ChangeCategoryId = (typeof CHANGE_CATEGORIES)[number]["id"];

export function canDecideStatus(status: string | null | undefined): boolean {
  return status === "pending_client_review" || status === "revised_resent";
}

export function validateChangeRequest(
  categories: string[],
  comment: string
): { ok: true } | { ok: false; error: string } {
  if (!categories.length) {
    return { ok: false, error: "Select at least one change category" };
  }
  if (!comment.trim()) {
    return {
      ok: false,
      error: "Add feedback describing the changes you need",
    };
  }
  return { ok: true };
}

export function composeChangeRequestComment(
  categories: string[],
  comment: string
): string {
  const categoryLabels = categories
    .map((c) => CHANGE_CATEGORIES.find((x) => x.id === c)?.label || c)
    .join(", ");
  return `[Categories: ${categoryLabels}]\n\n${comment.trim()}`;
}

export function buildSectionRefs(categories: string[]) {
  return categories.map((c) => ({
    category: c as ChangeCategoryId,
    label: CHANGE_CATEGORIES.find((x) => x.id === c)?.label,
  }));
}

/** Approval comment is optional — empty string becomes undefined for the API. */
export function normalizeApprovalComment(
  note: string | undefined | null
): string | undefined {
  const t = (note ?? "").trim();
  return t.length ? t : undefined;
}
