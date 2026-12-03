/**
 * Regression tests for client proposal decision helpers.
 * Run: node --experimental-strip-types scripts/client-proposal-decision.test.mjs
 * (or: node --import tsx scripts/… if strip-types unavailable)
 */
import { strict as assert } from "node:assert";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const __dirname = dirname(fileURLToPath(import.meta.url));
const helperPath = join(__dirname, "../lib/client-proposal-decision.ts");

async function loadHelpers() {
  try {
    return await import(pathToFileURL(helperPath).href);
  } catch {
    // Fallback: plain JS mirror if strip-types unsupported
    const require = createRequire(import.meta.url);
    void require;
    throw new Error(
      "Could not import TS helper. Run with Node 22+ --experimental-strip-types"
    );
  }
}

const {
  canDecideStatus,
  validateChangeRequest,
  composeChangeRequestComment,
  buildSectionRefs,
  normalizeApprovalComment,
  CHANGE_CATEGORIES,
} = await loadHelpers();

test("canDecideStatus allows pending and revised_resent only", () => {
  assert.equal(canDecideStatus("pending_client_review"), true);
  assert.equal(canDecideStatus("revised_resent"), true);
  assert.equal(canDecideStatus("changes_requested"), false);
  assert.equal(canDecideStatus("approved"), false);
  assert.equal(canDecideStatus("draft"), false);
});

test("validateChangeRequest requires categories and feedback", () => {
  assert.equal(validateChangeRequest([], "need pricing").ok, false);
  assert.equal(validateChangeRequest(["pricing"], "  ").ok, false);
  assert.equal(validateChangeRequest(["pricing"], "Please itemize").ok, true);
});

test("composeChangeRequestComment prefixes category labels", () => {
  const text = composeChangeRequestComment(["pricing", "timeline"], "Fix dates");
  assert.match(text, /\[Categories: Pricing, Timeline\]/);
  assert.match(text, /Fix dates/);
});

test("buildSectionRefs maps ids to labels", () => {
  const refs = buildSectionRefs(["scope"]);
  assert.equal(refs[0].category, "scope");
  assert.equal(refs[0].label, "Scope / deliverables");
});

test("normalizeApprovalComment treats blank as undefined", () => {
  assert.equal(normalizeApprovalComment(""), undefined);
  assert.equal(normalizeApprovalComment("   "), undefined);
  assert.equal(normalizeApprovalComment("Ready"), "Ready");
});

test("CHANGE_CATEGORIES covers required decision areas", () => {
  const ids = CHANGE_CATEGORIES.map((c) => c.id);
  for (const id of ["scope", "milestones", "pricing", "timeline", "payment", "other"]) {
    assert.ok(ids.includes(id), id);
  }
});
