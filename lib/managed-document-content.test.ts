import { describe, expect, it } from "vitest";
import {
  collectAdminEditedKeys,
  htmlToPlainPreview,
  isLikelyHtml,
  normalizeSectionHtml,
  plainTextToHtml,
  parseManagedSections,
} from "./managed-document-content";

describe("managed-document-content", () => {
  it("converts plain AI text to HTML paragraphs and lists", () => {
    const html = plainTextToHtml("Hello\n\n- One\n- Two");
    expect(isLikelyHtml(html)).toBe(true);
    expect(html).toContain("<p>");
    expect(html).toContain("<ul>");
  });

  it("preserves existing HTML", () => {
    const src = "<h2>Title</h2><p>Body</p>";
    expect(plainTextToHtml(src)).toBe(src);
  });

  it("parses structured sections and tracks admin edits", () => {
    const parsed = parseManagedSections({
      a: { body: "<p>x</p>", adminEdited: true, source: "admin" },
      b: { body: "plain", source: "ai" },
    });
    expect(parsed.a.adminEdited).toBe(true);
    expect(collectAdminEditedKeys(parsed)).toEqual(["a"]);
    expect(htmlToPlainPreview(plainTextToHtml(parsed.b.body))).toContain("plain");
  });

  it("normalizes empty editor HTML", () => {
    expect(normalizeSectionHtml("<p></p>")).toBe("");
    expect(normalizeSectionHtml("<p>Hi</p>")).toContain("Hi");
  });
});
