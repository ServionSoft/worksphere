"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SectionCard } from "@/components/shared/section-card";
import {
  createApiScopeVersion,
  fetchAiStatus,
  generateApiProposal,
  listApiScopeVersions,
  patchApiScopeVersion,
  reviseApiScopeVersion,
  sendApiScopeVersion,
  syncApiScopeMilestones,
  type ScopeMilestoneItem,
  type ScopeVersion,
} from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import { formatCurrency, formatDate } from "@/lib/format";
import { downloadProposalPdf } from "@/lib/proposal-pdf";
import type { Project } from "@/lib/types";
import { useWorkspaceStore } from "@/lib/workspace-store";

function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((v) => String(v)).filter(Boolean);
}

function draftHasAdminContent(version: ScopeVersion | null): boolean {
  if (!version) return false;
  if (version.structuredScope?.trim()) return true;
  if (version.paymentTerms?.trim()) return true;
  if (version.timelineSummary?.trim()) return true;
  if (version.milestones?.some((m) => m.title?.trim() && m.clientPrice > 0)) {
    return true;
  }
  return false;
}

const statusLabel: Record<string, string> = {
  draft: "Draft",
  pending_client_review: "Pending client review",
  changes_requested: "Changes requested",
  revised_resent: "Revised & resent",
  approved: "Approved",
  superseded: "Superseded",
};

export function ProjectProposalStudio({ project }: { project: Project }) {
  const { workspaceId, workspace } = useWorkspaceStore();
  const apiMode = isApiDataSource();
  const [versions, setVersions] = useState<ScopeVersion[]>([]);
  const [active, setActive] = useState<ScopeVersion | null>(null);
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiAvailable, setAiAvailable] = useState<boolean | null>(null);

  const reload = useCallback(async () => {
    if (!apiMode || !workspaceId) return;
    setLoading(true);
    try {
      const rows = await listApiScopeVersions(workspaceId, project.id);
      setVersions(rows);
      const current =
        rows.find((v) =>
          ["draft", "pending_client_review", "changes_requested", "revised_resent"].includes(
            v.status
          )
        ) ??
        rows.find((v) => v.status === "approved") ??
        rows[0] ??
        null;
      setActive(current);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load proposals");
    } finally {
      setLoading(false);
    }
  }, [apiMode, workspaceId, project.id]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    let cancelled = false;
    async function loadAi() {
      if (!apiMode) return;
      try {
        const status = await fetchAiStatus();
        if (!cancelled) {
          setAiAvailable(
            (status.proposalGeneration ?? status.milestoneGeneration) ===
              "available"
          );
        }
      } catch {
        if (!cancelled) setAiAvailable(false);
      }
    }
    void loadAi();
    return () => {
      cancelled = true;
    };
  }, [apiMode]);

  async function generateWithAi(mode: "fill_empty" | "replace_all") {
    if (!workspaceId) return;
    setAiBusy(true);
    try {
      const result = await generateApiProposal(workspaceId, project.id, {
        scopeVersionId: active?.status === "draft" ? active.id : undefined,
        mode,
        persist: true,
      });
      if (result.scopeVersion) {
        setActive(result.scopeVersion);
      }
      const missing = asStringList(result.package?.missingInformation);
      const warnings = asStringList(result.package?.warnings);
      if (missing.length || warnings.length) {
        toast.message("Proposal generated — review flagged items", {
          description: [...warnings, ...missing].slice(0, 3).join(" · "),
        });
      } else {
        toast.success("AI proposal draft ready for review");
      }
      await reload();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "AI proposal generation failed"
      );
    } finally {
      setAiBusy(false);
    }
  }

  async function handleGenerateClick() {
    if (!workspaceId) return;
    if (aiAvailable === false) {
      toast.error(
        "AI proposal generation is unavailable. Configure OPENAI_API_KEY or fill the proposal manually."
      );
      return;
    }
    if (active && active.status !== "draft") {
      toast.error("Create a revision draft before regenerating with AI.");
      return;
    }
    if (draftHasAdminContent(active)) {
      const replace = window.confirm(
        "This draft already has Admin edits.\n\nOK = Replace all generated fields with a fresh AI draft (raw client scope stays frozen).\nCancel = Only fill empty fields and preserve your edits."
      );
      await generateWithAi(replace ? "replace_all" : "fill_empty");
      return;
    }
    await generateWithAi("replace_all");
  }

  async function createDraft() {
    if (!workspaceId) return;
    setBusy(true);
    try {
      const created = await createApiScopeVersion(workspaceId, project.id, {
        objectives: project.objectives,
        structuredScope: "",
      });
      try {
        const synced = await syncApiScopeMilestones(workspaceId, created.id);
        setActive(synced);
      } catch {
        setActive(created);
      }
      toast.success("Draft proposal created (raw scope preserved)");
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Create failed");
    } finally {
      setBusy(false);
    }
  }

  async function saveDraft() {
    if (!workspaceId || !active || active.status !== "draft") return;
    setBusy(true);
    try {
      const saved = await patchApiScopeVersion(workspaceId, active.id, {
        title: active.title,
        objectives: active.objectives,
        structuredScope: active.structuredScope,
        deliverables: active.deliverables,
        paymentTerms: active.paymentTerms,
        timelineSummary: active.timelineSummary,
        milestones: active.milestones,
      });
      setActive(saved);
      toast.success("Draft saved");
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    if (!workspaceId || !active) return;
    setBusy(true);
    try {
      const sent = await sendApiScopeVersion(workspaceId, active.id);
      setActive(sent);
      toast.success("Proposal sent to client");
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Send failed");
    } finally {
      setBusy(false);
    }
  }

  async function revise() {
    if (!workspaceId || !active) return;
    setBusy(true);
    try {
      const next = await reviseApiScopeVersion(workspaceId, active.id);
      setActive(next);
      toast.success(`Revision draft v${next.versionNumber} created`);
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Revise failed");
    } finally {
      setBusy(false);
    }
  }

  function updateMilestone(index: number, patch: Partial<ScopeMilestoneItem>) {
    if (!active || active.status !== "draft") return;
    const milestones = active.milestones.map((m, i) =>
      i === index ? { ...m, ...patch } : m
    );
    const totalClientPrice = milestones.reduce(
      (sum, m) => sum + (Number(m.clientPrice) || 0),
      0
    );
    setActive({ ...active, milestones, totalClientPrice });
  }

  function addMilestone() {
    if (!active || active.status !== "draft") return;
    setActive({
      ...active,
      milestones: [
        ...active.milestones,
        {
          title: `Milestone ${active.milestones.length + 1}`,
          description: "",
          deliverables: [],
          acceptanceCriteria: "",
          estimatedDays: null,
          dueDate: null,
          clientPrice: 0,
          currency: active.currency || "USD",
          sortOrder: active.milestones.length,
        },
      ],
    });
  }

  if (!apiMode) {
    return (
      <SectionCard title="Client proposal">
        <p className="text-sm text-muted-foreground">
          Proposal studio requires API mode.
        </p>
      </SectionCard>
    );
  }

  const editable = active?.status === "draft";
  const canSend = active?.status === "draft";
  const canRevise =
    active?.status === "changes_requested" ||
    active?.status === "pending_client_review" ||
    active?.status === "revised_resent";

  return (
    <div className="flex flex-col gap-4">
      <SectionCard
        title="Client proposal studio"
        description="Create project → Generate with AI → Review/Edit → Save draft → Send to client. Raw client requirements stay frozen. AI does not touch the Production Plan."
        action={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={loading || busy || aiBusy} onClick={() => void reload()}>
              Refresh
            </Button>
            <Button
              size="sm"
              disabled={busy || aiBusy || (active != null && active.status !== "draft")}
              onClick={() => void handleGenerateClick()}
            >
              {aiBusy
                ? "Generating…"
                : draftHasAdminContent(active)
                  ? "Regenerate with AI"
                  : "Generate Proposal with AI"}
            </Button>
            {!active || active.status === "approved" || active.status === "superseded" ? (
              <Button size="sm" variant="outline" disabled={busy || aiBusy} onClick={() => void createDraft()}>
                New draft
              </Button>
            ) : null}
            {editable ? (
              <>
                <Button size="sm" variant="outline" disabled={busy || aiBusy} onClick={() => void saveDraft()}>
                  Save draft
                </Button>
                <Button size="sm" variant="outline" disabled={busy || aiBusy} onClick={() => setPreview((p) => !p)}>
                  {preview ? "Edit" : "Preview"}
                </Button>
                <Button size="sm" disabled={busy || aiBusy || !canSend} onClick={() => void send()}>
                  Send to client
                </Button>
              </>
            ) : null}
            {canRevise ? (
              <Button size="sm" disabled={busy || aiBusy} onClick={() => void revise()}>
                Create revision
              </Button>
            ) : null}
            {active ? (
              <Button
                size="sm"
                variant="outline"
                disabled={busy || aiBusy}
                onClick={() => {
                  try {
                    downloadProposalPdf({
                      version: active,
                      projectName: project.name,
                      clientName: project.clientName,
                      agencyName: workspace?.name,
                      includeInternalBudgets: true,
                    });
                    toast.success("PDF downloaded");
                  } catch (err) {
                    toast.error(
                      err instanceof Error
                        ? err.message
                        : "Could not generate PDF"
                    );
                  }
                }}
              >
                Download PDF
              </Button>
            ) : null}
          </div>
        }
      >
        {loading && !active ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : null}
        {!loading && !active ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              No proposal yet. Generate with AI from saved project scope, budget, contract type, and dates — or create a blank draft.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={busy || aiBusy} onClick={() => void handleGenerateClick()}>
                {aiBusy ? "Generating…" : "Generate Proposal with AI"}
              </Button>
              <Button size="sm" variant="outline" disabled={busy || aiBusy} onClick={() => void createDraft()}>
                Create blank draft
              </Button>
            </div>
          </div>
        ) : null}

        {active ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">v{active.versionNumber}</Badge>
              <Badge>{statusLabel[active.status] ?? active.status}</Badge>
              <span className="text-xs text-muted-foreground">
                Total {formatCurrency(active.totalClientPrice, active.currency)}
              </span>
              {active.sentAt ? (
                <span className="text-xs text-muted-foreground">
                  Sent {formatDate(active.sentAt)}
                </span>
              ) : null}
              {active.approval?.decision === "approved" ? (
                <span className="text-xs text-emerald-700">
                  Approved {formatDate(active.approval.decidedAt)}
                </span>
              ) : null}
            </div>

            {active.revisionRequests?.length ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm">
                <p className="font-medium">Client change requests</p>
                {active.revisionRequests.map((r) => (
                  <p key={r.id} className="mt-1 text-muted-foreground">
                    {r.comment}
                  </p>
                ))}
              </div>
            ) : null}

            <div>
              <label className="text-xs font-medium">Raw client requirements (frozen)</label>
              <Textarea
                className="mt-1"
                rows={4}
                value={active.rawRequirements}
                disabled
                readOnly
              />
            </div>

            <AiReviewFlags pricingSummary={active.pricingSummary} />

            {preview || !editable ? (
              <ProposalPreview version={active} staff />
            ) : (
              <div className="grid gap-3">
                <div>
                  <label className="text-xs font-medium">Title</label>
                  <Input
                    className="mt-1"
                    value={active.title}
                    onChange={(e) => setActive({ ...active, title: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-xs font-medium">Objectives</label>
                  <Textarea
                    className="mt-1"
                    rows={3}
                    value={active.objectives}
                    onChange={(e) =>
                      setActive({ ...active, objectives: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="text-xs font-medium">Structured scope</label>
                  <Textarea
                    className="mt-1"
                    rows={6}
                    value={active.structuredScope}
                    onChange={(e) =>
                      setActive({ ...active, structuredScope: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="text-xs font-medium">
                    Payment terms (draft schedule — confirm before send)
                  </label>
                  <Textarea
                    className="mt-1 font-mono text-xs"
                    rows={10}
                    value={active.paymentTerms}
                    onChange={(e) =>
                      setActive({ ...active, paymentTerms: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="text-xs font-medium">Timeline summary</label>
                  <Textarea
                    className="mt-1"
                    rows={2}
                    value={active.timelineSummary}
                    onChange={(e) =>
                      setActive({ ...active, timelineSummary: e.target.value })
                    }
                  />
                </div>

                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">Milestones</p>
                  <Button size="sm" variant="outline" onClick={addMilestone}>
                    Add milestone
                  </Button>
                </div>
                {active.milestones.map((m, index) => (
                  <div
                    key={`${m.title}-${index}`}
                    className="grid gap-2 rounded-lg border border-border p-3"
                  >
                    <Input
                      value={m.title}
                      onChange={(e) =>
                        updateMilestone(index, { title: e.target.value })
                      }
                      placeholder="Milestone title"
                    />
                    <Textarea
                      rows={2}
                      value={m.description}
                      onChange={(e) =>
                        updateMilestone(index, { description: e.target.value })
                      }
                      placeholder="Description"
                    />
                    <Textarea
                      rows={2}
                      value={m.acceptanceCriteria}
                      onChange={(e) =>
                        updateMilestone(index, {
                          acceptanceCriteria: e.target.value,
                        })
                      }
                      placeholder="Acceptance criteria"
                    />
                    <Textarea
                      rows={2}
                      value={(m.deliverables || []).join("\n")}
                      onChange={(e) =>
                        updateMilestone(index, {
                          deliverables: e.target.value
                            .split("\n")
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="Deliverables (one per line)"
                    />
                    <div className="grid gap-2 sm:grid-cols-4">
                      <div>
                        <label className="text-[11px] text-muted-foreground">
                          Client price (billed)
                        </label>
                        <Input
                          type="number"
                          min={0}
                          value={m.clientPrice}
                          onChange={(e) =>
                            updateMilestone(index, {
                              clientPrice: Number(e.target.value) || 0,
                            })
                          }
                          placeholder="Client price"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-muted-foreground">
                          Due date
                        </label>
                        <Input
                          type="date"
                          value={m.dueDate ?? ""}
                          onChange={(e) =>
                            updateMilestone(index, {
                              dueDate: e.target.value || null,
                            })
                          }
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-muted-foreground">
                          Duration (estimatedDays)
                        </label>
                        <Input
                          type="number"
                          min={0}
                          value={m.estimatedDays ?? ""}
                          onChange={(e) =>
                            updateMilestone(index, {
                              estimatedDays: e.target.value
                                ? Number(e.target.value)
                                : null,
                            })
                          }
                          placeholder="Days"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-muted-foreground">
                          Dev budget (internal only)
                        </label>
                        <Input
                          type="number"
                          min={0}
                          value={m.developerBudget ?? ""}
                          onChange={(e) =>
                            updateMilestone(index, {
                              developerBudget: e.target.value
                                ? Number(e.target.value)
                                : undefined,
                            })
                          }
                          placeholder="Internal"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </SectionCard>

      {versions.length > 1 ? (
        <SectionCard title="Version history" bodyClassName="p-0">
          <ul className="divide-y divide-border">
            {versions.map((v) => (
              <li key={v.id}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between px-5 py-3 text-left hover:bg-muted/40"
                  onClick={() => setActive(v)}
                >
                  <span className="text-sm font-medium">
                    v{v.versionNumber} · {v.title}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {statusLabel[v.status] ?? v.status}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}
    </div>
  );
}

function AiReviewFlags({
  pricingSummary,
}: {
  pricingSummary: Record<string, unknown> | undefined;
}) {
  if (!pricingSummary) return null;
  const assumptions = asStringList(pricingSummary.assumptions);
  const missing = asStringList(pricingSummary.missingInformation);
  const warnings = asStringList(pricingSummary.warnings);
  if (!assumptions.length && !missing.length && !warnings.length) return null;

  return (
    <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-sm">
      <p className="font-medium text-amber-950">
        AI draft — Admin review required (not client-approved terms)
      </p>
      {warnings.length ? (
        <div>
          <p className="text-xs font-medium text-amber-900">Warnings</p>
          <ul className="mt-1 list-disc pl-5 text-amber-900/90">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {missing.length ? (
        <div>
          <p className="text-xs font-medium text-amber-900">Missing information</p>
          <ul className="mt-1 list-disc pl-5 text-amber-900/90">
            {missing.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {assumptions.length ? (
        <div>
          <p className="text-xs font-medium text-amber-900">Assumptions</p>
          <ul className="mt-1 list-disc pl-5 text-amber-900/90">
            {assumptions.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

export function ProposalPreview({
  version,
  staff = false,
}: {
  version: ScopeVersion;
  staff?: boolean;
}) {
  return (
    <div className="space-y-4 text-sm">
      <div>
        <p className="text-xs font-medium text-muted-foreground">Objectives</p>
        <p className="mt-1 whitespace-pre-wrap">{version.objectives || "—"}</p>
      </div>
      <div>
        <p className="text-xs font-medium text-muted-foreground">Structured scope</p>
        <p className="mt-1 whitespace-pre-wrap">
          {version.structuredScope || "—"}
        </p>
      </div>
      {version.deliverables?.length ? (
        <div>
          <p className="text-xs font-medium text-muted-foreground">Deliverables</p>
          <ul className="mt-1 list-disc pl-5 text-muted-foreground">
            {version.deliverables.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <div>
        <p className="text-xs font-medium text-muted-foreground">Payment terms</p>
        <p className="mt-1 whitespace-pre-wrap">{version.paymentTerms || "—"}</p>
      </div>
      <div>
        <p className="text-xs font-medium text-muted-foreground">Timeline</p>
        <p className="mt-1 whitespace-pre-wrap">
          {version.timelineSummary || "—"}
        </p>
      </div>
      <div>
        <p className="text-xs font-medium text-muted-foreground">
          Total · {formatCurrency(version.totalClientPrice, version.currency)}
        </p>
      </div>
      <ul className="space-y-3">
        {version.milestones.map((m, i) => (
          <li key={`${m.title}-${i}`} className="rounded-lg border border-border p-3">
            <p className="font-medium">{m.title}</p>
            <p className="mt-1 text-muted-foreground whitespace-pre-wrap">
              {m.description}
            </p>
            {m.deliverables?.length ? (
              <ul className="mt-2 list-disc pl-5 text-muted-foreground">
                {m.deliverables.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            ) : null}
            {m.acceptanceCriteria ? (
              <p className="mt-2 text-xs">
                <span className="font-medium">Acceptance: </span>
                {m.acceptanceCriteria}
              </p>
            ) : null}
            <p className="mt-2 text-xs tabular-nums">
              {formatCurrency(m.clientPrice, m.currency)}
              {m.estimatedDays ? ` · ${m.estimatedDays} days` : ""}
              {staff && m.developerBudget != null
                ? ` · internal budget ${formatCurrency(m.developerBudget, m.currency)}`
                : ""}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
