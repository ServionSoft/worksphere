/** Structured managed-document section content helpers (Phase 4 TipTap HTML). */

export type ManagedSectionContent = {
  body: string;
  tables?: Array<{
    headers?: string[];
    rows?: string[][];
  }>;
  source?: "ai" | "admin" | "manual";
  adminEdited?: boolean;
  lastGeneratedAt?: string | null;
};

export function isLikelyHtml(value: string): boolean {
  return /<\/?[a-z][\s\S]*>/i.test(value.trim());
}

/** Escape plain text for HTML. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Convert legacy plain-text / markdown-ish AI body into TipTap-friendly HTML. */
export function plainTextToHtml(raw: string): string {
  const text = String(raw ?? "").replace(/\r\n/g, "\n").trim();
  if (!text) return "<p></p>";
  if (isLikelyHtml(text)) return text;

  const blocks = text.split(/\n{2,}/);
  return blocks
    .map((block) => {
      const lines = block.split("\n").map((l) => l.trimEnd());
      const bulletLines = lines.filter((l) => /^[-*•]\s+/.test(l));
      const numberedLines = lines.filter((l) => /^\d+[.)]\s+/.test(l));
      if (bulletLines.length === lines.length && lines.length > 0) {
        return `<ul>${lines
          .map((l) => `<li>${escapeHtml(l.replace(/^[-*•]\s+/, ""))}</li>`)
          .join("")}</ul>`;
      }
      if (numberedLines.length === lines.length && lines.length > 0) {
        return `<ol>${lines
          .map((l) => `<li>${escapeHtml(l.replace(/^\d+[.)]\s+/, ""))}</li>`)
          .join("")}</ol>`;
      }
      return `<p>${escapeHtml(lines.join("\n")).replace(/\n/g, "<br>")}</p>`;
    })
    .join("");
}

export function htmlToPlainPreview(html: string, max = 160): string {
  const text = String(html ?? "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

export function parseManagedSections(
  contentJson: Record<string, unknown> | null | undefined
): Record<string, ManagedSectionContent> {
  if (!contentJson || typeof contentJson !== "object") return {};
  const out: Record<string, ManagedSectionContent> = {};
  for (const [key, raw] of Object.entries(contentJson)) {
    if (!raw || typeof raw !== "object") continue;
    const v = raw as Record<string, unknown>;
    out[key] = {
      body: typeof v.body === "string" ? v.body : "",
      tables: Array.isArray(v.tables)
        ? (v.tables as ManagedSectionContent["tables"])
        : [],
      source:
        v.source === "ai" || v.source === "admin" || v.source === "manual"
          ? v.source
          : v.adminEdited
            ? "admin"
            : "manual",
      adminEdited: Boolean(v.adminEdited),
      lastGeneratedAt:
        typeof v.lastGeneratedAt === "string" ? v.lastGeneratedAt : null,
    };
  }
  return out;
}

export function sectionEditorHtml(section: ManagedSectionContent | undefined) {
  return plainTextToHtml(section?.body ?? "");
}

export function normalizeSectionHtml(html: string): string {
  const trimmed = html.replace(/\s+/g, " ").trim();
  if (
    !trimmed ||
    trimmed === "<p></p>" ||
    trimmed === '<p><br></p>' ||
    trimmed === "<p><br/></p>"
  ) {
    return "";
  }
  return html;
}

export function collectAdminEditedKeys(
  sections: Record<string, ManagedSectionContent>,
  explicit?: string[]
): string[] {
  const keys = new Set(explicit ?? []);
  for (const [key, section] of Object.entries(sections)) {
    if (section.adminEdited || section.source === "admin") keys.add(key);
  }
  return Array.from(keys);
}

export function titleCaseKey(key: string): string {
  return key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
