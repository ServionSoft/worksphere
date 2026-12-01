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
import type { Project } from "@/lib/types";
import { useWorkspaceStore } from "@/lib/workspace-store";

const statusLabel: Record<string, string> = {
  draft: "Draft",
  pending_client_review: "Pending client review",
  changes_requested: "Changes requested",
  revised_resent: "Revised & resent",
  approved: "Approved",
  superseded: "Superseded",
};

export function ProjectProposalStudio({ project }: { project: Project }) {
  const { workspaceId } = useWorkspaceStore();
  const apiMode = isApiDataSource();
  const [versions, setVersions] = useState<ScopeVersion[]>([]);
  const [active, setActive] = useState<ScopeVersion | null>(null);
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);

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
    active?.status === "pending_client_review";

  return (
    <div className="flex flex-col gap-4">
      <SectionCard
        title="Client proposal studio"
        description="Versioned proposals for client review. Raw client requirements stay frozen on each version. Approval does not activate the production plan (Phase B)."
        action={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={loading || busy} onClick={() => void reload()}>
              Refresh
            </Button>
            {!active || active.status === "approved" || active.status === "superseded" ? (
              <Button size="sm" disabled={busy} onClick={() => void createDraft()}>
                New draft
              </Button>
            ) : null}
            {editable ? (
              <>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void saveDraft()}>
                  Save draft
                </Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => setPreview((p) => !p)}>
                  {preview ? "Edit" : "Preview"}
                </Button>
                <Button size="sm" disabled={busy || !canSend} onClick={() => void send()}>
                  Send to client
                </Button>
              </>
            ) : null}
            {canRevise ? (
              <Button size="sm" disabled={busy} onClick={() => void revise()}>
                Create revision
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
              No proposal yet. Create a draft from the project&apos;s raw scope.
            </p>
            <Button size="sm" disabled={busy} onClick={() => void createDraft()}>
              Create draft proposal
            </Button>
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
                  <label className="text-xs font-medium">Payment terms</label>
                  <Textarea
                    className="mt-1"
                    rows={2}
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
                    <div className="grid gap-2 sm:grid-cols-3">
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
                        placeholder="Est. days"
                      />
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
                        placeholder="Dev budget (internal)"
                      />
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
