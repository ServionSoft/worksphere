"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Bot, Check, MessageSquareWarning, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { ProposalPreview } from "@/components/projects/detail/project-proposal-studio";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { postAiChat } from "@/lib/api/platform-api";
import {
  approveApiScopeVersion,
  getApiProjectBaseline,
  getApiScopeVersion,
  listApiScopeVersions,
  requestApiScopeChanges,
  type ContractBaseline,
  type ScopeVersion,
  type ScopeVersionStatus,
} from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import { formatCurrency, formatDate } from "@/lib/format";
import { useWorkspaceStore } from "@/lib/workspace-store";
import { cn } from "@/lib/utils";

const statusLabel: Record<string, string> = {
  pending_client_review: "Awaiting your review",
  changes_requested: "Changes requested",
  revised_resent: "Revised — please re-review",
  approved: "Approved",
  superseded: "Superseded",
};

const nextStepCopy: Record<string, string> = {
  pending_client_review:
    "Review the proposal. Approve if it looks right, or request changes with clear feedback.",
  revised_resent:
    "Your agency revised this proposal. Re-review and approve, or request further changes.",
  changes_requested:
    "Feedback sent. Your agency will revise and resend — no action needed until then.",
  approved:
    "Contract baseline is locked. Your agency will continue onboarding and planning.",
  superseded: "This version was replaced by a newer proposal.",
};

const CHANGE_CATEGORIES: Array<{
  id: "scope" | "milestones" | "pricing" | "timeline" | "payment" | "other";
  label: string;
  hint: string;
}> = [
  { id: "scope", label: "Scope / deliverables", hint: "What's missing or wrong" },
  { id: "milestones", label: "Milestones", hint: "Phases, order, acceptance" },
  { id: "pricing", label: "Pricing", hint: "Totals or milestone amounts" },
  { id: "timeline", label: "Timeline", hint: "Dates or duration" },
  { id: "payment", label: "Payment terms", hint: "Schedule or deposits" },
  { id: "other", label: "Other", hint: "Anything else" },
];

type DecisionMode = "approve" | "changes" | null;

function statusTone(status: string) {
  if (status === "approved") return "default" as const;
  if (status === "changes_requested") return "outline" as const;
  if (status === "revised_resent" || status === "pending_client_review")
    return "secondary" as const;
  return "outline" as const;
}

export function ClientProposalList() {
  const { workspaceId, projects } = useWorkspaceStore();
  const [rows, setRows] = useState<
    { projectId: string; projectName: string; version: ScopeVersion }[]
  >([]);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    if (!isApiDataSource() || !workspaceId) return;
    setLoading(true);
    try {
      const collected: {
        projectId: string;
        projectName: string;
        version: ScopeVersion;
      }[] = [];
      for (const p of projects) {
        try {
          const versions = await listApiScopeVersions(workspaceId, p.id);
          for (const v of versions) {
            if (v.status === "draft") continue;
            collected.push({
              projectId: p.id,
              projectName: p.name,
              version: v,
            });
          }
        } catch {
          /* project may be inaccessible */
        }
      }
      collected.sort((a, b) =>
        (b.version.sentAt || b.version.createdAt).localeCompare(
          a.version.sentAt || a.version.createdAt
        )
      );
      setRows(collected);
    } finally {
      setLoading(false);
    }
  }, [workspaceId, projects]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Proposals"
        description="Review scope, milestones, pricing and timeline. Approve or request changes."
        actions={
          <Button size="sm" variant="outline" disabled={loading} onClick={() => void reload()}>
            Refresh
          </Button>
        }
      />
      <SectionCard title="Your proposals" bodyClassName="p-0">
        <ul className="divide-y divide-border">
          {rows.map(({ projectId, projectName, version }) => (
            <li key={version.id}>
              <Link
                href={`/client/proposals/${version.id}`}
                className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-muted/40"
              >
                <div>
                  <p className="text-sm font-medium">
                    {projectName} · v{version.versionNumber}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatCurrency(version.totalClientPrice, version.currency)}
                    {version.sentAt ? ` · sent ${formatDate(version.sentAt)}` : ""}
                  </p>
                </div>
                <Badge variant={statusTone(version.status)}>
                  {statusLabel[version.status] ?? version.status}
                </Badge>
              </Link>
              <span className="sr-only">{projectId}</span>
            </li>
          ))}
          {!loading && rows.length === 0 ? (
            <li className="px-5 py-10 text-center text-sm text-muted-foreground">
              No proposals yet.
            </li>
          ) : null}
        </ul>
      </SectionCard>
    </div>
  );
}

export function ClientProposalDetail({ versionId }: { versionId: string }) {
  const { workspaceId } = useWorkspaceStore();
  const [version, setVersion] = useState<ScopeVersion | null>(null);
  const [baseline, setBaseline] = useState<ContractBaseline | null>(null);
  const [approveNote, setApproveNote] = useState("");
  const [changeComment, setChangeComment] = useState("");
  const [categories, setCategories] = useState<string[]>([]);
  const [mode, setMode] = useState<DecisionMode>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiInput, setAiInput] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMessages, setAiMessages] = useState<
    Array<{ role: "user" | "assistant"; text: string }>
  >([]);
  const decisionRef = useRef<HTMLDivElement | null>(null);

  const reload = useCallback(async () => {
    if (!isApiDataSource()) {
      setLoading(false);
      return;
    }
    if (!workspaceId) {
      setLoading(true);
      return;
    }
    setLoading(true);
    try {
      const row = await getApiScopeVersion(workspaceId, versionId);
      setVersion(row);
      if (row.status === "approved" && row.projectId) {
        const b = await getApiProjectBaseline(workspaceId, row.projectId).catch(
          () => null
        );
        setBaseline(b);
      } else {
        setBaseline(null);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load proposal");
      setVersion(null);
      setBaseline(null);
    } finally {
      setLoading(false);
    }
  }, [workspaceId, versionId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const canDecide =
    version?.status === "pending_client_review" ||
    version?.status === "revised_resent";

  const sectionRefs = useMemo(
    () =>
      categories.map((c) => ({
        category: c as
          | "scope"
          | "milestones"
          | "pricing"
          | "timeline"
          | "payment"
          | "other",
        label: CHANGE_CATEGORIES.find((x) => x.id === c)?.label,
      })),
    [categories]
  );

  function toggleCategory(id: string) {
    setCategories((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function scrollToDecision(next: DecisionMode) {
    setMode(next);
    requestAnimationFrame(() => {
      decisionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  async function approve() {
    if (!workspaceId || !version) return;
    setBusy(true);
    try {
      const next = await approveApiScopeVersion(
        workspaceId,
        version.id,
        approveNote.trim() || undefined
      );
      setVersion(next);
      setMode(null);
      toast.success("Proposal approved");
      if (next.projectId) {
        const b = await getApiProjectBaseline(workspaceId, next.projectId).catch(
          () => null
        );
        setBaseline(b);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Approval failed");
    } finally {
      setBusy(false);
    }
  }

  async function requestChanges() {
    if (!workspaceId || !version) return;
    if (!categories.length) {
      toast.error("Select at least one change category");
      return;
    }
    if (!changeComment.trim()) {
      toast.error("Add feedback describing the changes you need");
      return;
    }
    setBusy(true);
    try {
      const categoryLabels = categories
        .map((c) => CHANGE_CATEGORIES.find((x) => x.id === c)?.label || c)
        .join(", ");
      const composed = `[Categories: ${categoryLabels}]\n\n${changeComment.trim()}`;
      const next = await requestApiScopeChanges(
        workspaceId,
        version.id,
        composed,
        sectionRefs
      );
      setVersion(next);
      setMode(null);
      setChangeComment("");
      setCategories([]);
      toast.success("Change request sent to your agency");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }

  async function askAi() {
    if (!workspaceId || !version || !aiInput.trim()) return;
    const question = aiInput.trim();
    setAiInput("");
    setAiMessages((m) => [...m, { role: "user", text: question }]);
    setAiBusy(true);
    try {
      const res = await postAiChat(question, workspaceId, {
        scopeVersionId: version.id,
      });
      setAiMessages((m) => [
        ...m,
        { role: "assistant", text: res.reply || "No response." },
      ]);
      if (res.suggestedChangeRequest?.comment) {
        setMode("changes");
        setChangeComment(res.suggestedChangeRequest.comment);
        if (res.suggestedChangeRequest.categories?.length) {
          setCategories(res.suggestedChangeRequest.categories);
        }
        toast.message("Draft loaded into Request changes — review before sending");
      }
      if (res.actionsBlocked) {
        toast.message("AI cannot approve or edit — use the buttons below");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "AI request failed");
      setAiMessages((m) => [
        ...m,
        {
          role: "assistant",
          text: "Sorry — I couldn't answer that. Try again in a moment.",
        },
      ]);
    } finally {
      setAiBusy(false);
    }
  }

  if (!workspaceId && isApiDataSource()) {
    return (
      <p className="text-sm text-muted-foreground">Connecting to workspace…</p>
    );
  }

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading proposal…</p>;
  }
  if (!version) {
    return (
      <div className="rounded-xl border border-dashed border-border px-6 py-16 text-center">
        <p className="font-semibold">Proposal unavailable</p>
        <Button className="mt-4" render={<Link href="/client/proposals" />} nativeButton={false}>
          Back to proposals
        </Button>
      </div>
    );
  }

  const status = version.status as ScopeVersionStatus;

  return (
    <div className={cn("flex flex-col gap-5", canDecide ? "pb-28" : undefined)}>
      <PageHeader
        title={version.title}
        description={`Version ${version.versionNumber}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={statusTone(status)}>
              {statusLabel[status] ?? status}
            </Badge>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setAiOpen((o) => !o)}
            >
              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
              Ask AI
            </Button>
            <Button
              size="sm"
              variant="outline"
              render={<Link href="/client/proposals" />}
              nativeButton={false}
            >
              All proposals
            </Button>
          </div>
        }
      />

      <p className="rounded-lg border border-border/80 bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
        {nextStepCopy[status] ?? "Review this proposal with your agency."}
      </p>

      {version.approval?.decision === "approved" ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm dark:border-emerald-900 dark:bg-emerald-950/40">
          Approved on {formatDate(version.approval.decidedAt)}. An immutable
          contract baseline was locked. Your agency will complete onboarding before
          production planning — the production plan was not auto-activated.
        </p>
      ) : null}

      {baseline ? (
        <SectionCard title="Approved contract baseline">
          <div className="space-y-2 text-sm">
            <p>
              Baseline v{baseline.baselineNumber} · locked{" "}
              {formatDate(baseline.approvedAt)} ·{" "}
              {formatCurrency(baseline.totalClientPrice, baseline.currency)}
            </p>
            <p className="text-muted-foreground">
              Read-only contractual terms. Internal planning does not change this
              snapshot.
            </p>
          </div>
        </SectionCard>
      ) : null}

      {version.revisionRequests && version.revisionRequests.length > 0 ? (
        <SectionCard title="Revision history">
          <ul className="space-y-3">
            {version.revisionRequests.map((r) => (
              <li
                key={r.id}
                className="rounded-lg border border-border/70 bg-card px-3 py-2 text-sm"
              >
                <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>{formatDate(r.createdAt)}</span>
                  <Badge variant="outline">{r.status}</Badge>
                  {Array.isArray(r.sectionRefs) && r.sectionRefs.length > 0 ? (
                    <span>
                      {(r.sectionRefs as { category?: string; label?: string }[])
                        .map((s) => s.label || s.category)
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  ) : null}
                </div>
                <p className="whitespace-pre-wrap text-foreground">{r.comment}</p>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}

      <SectionCard title="Proposal details">
        <ProposalPreview version={version} />
      </SectionCard>

      {aiOpen ? (
        <SectionCard
          title="Ask about this proposal"
          description="AI can explain scope, pricing and timeline, or draft change-request wording. It cannot approve or edit."
        >
          <div className="flex flex-col gap-3">
            <div className="max-h-64 space-y-2 overflow-y-auto rounded-lg border border-border/60 bg-muted/20 p-3 text-sm">
              {aiMessages.length === 0 ? (
                <p className="text-muted-foreground">
                  Try: “Explain the milestones” or “Draft a change request about pricing”.
                </p>
              ) : (
                aiMessages.map((m, i) => (
                  <div
                    key={`${m.role}-${i}`}
                    className={cn(
                      "rounded-md px-2.5 py-2",
                      m.role === "user"
                        ? "ml-8 bg-background"
                        : "mr-4 bg-muted/50"
                    )}
                  >
                    <p className="mb-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                      {m.role === "user" ? "You" : "Assistant"}
                    </p>
                    <p className="whitespace-pre-wrap">{m.text}</p>
                  </div>
                ))
              )}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Textarea
                rows={2}
                value={aiInput}
                onChange={(e) => setAiInput(e.target.value)}
                placeholder="Ask a question…"
                className="flex-1"
              />
              <Button
                disabled={aiBusy || !aiInput.trim()}
                onClick={() => void askAi()}
                className="sm:self-end"
              >
                <Bot className="mr-1.5 h-3.5 w-3.5" />
                {aiBusy ? "Thinking…" : "Ask"}
              </Button>
            </div>
          </div>
        </SectionCard>
      ) : null}

      {canDecide ? (
        <div ref={decisionRef} id="proposal-decision">
          <SectionCard title="Your decision">
            <div className="mb-4 flex flex-wrap gap-2">
              <Button
                variant={mode === "approve" ? "default" : "outline"}
                onClick={() => setMode("approve")}
              >
                <Check className="mr-1.5 h-3.5 w-3.5" />
                Approve
              </Button>
              <Button
                variant={mode === "changes" ? "default" : "outline"}
                onClick={() => setMode("changes")}
              >
                <MessageSquareWarning className="mr-1.5 h-3.5 w-3.5" />
                Request changes
              </Button>
            </div>

            {mode === "approve" ? (
              <div className="flex max-w-xl flex-col gap-3">
                <p className="text-sm text-muted-foreground">
                  Approving locks an immutable contract baseline. Optional note only.
                </p>
                <Textarea
                  rows={3}
                  value={approveNote}
                  onChange={(e) => setApproveNote(e.target.value)}
                  placeholder="Optional approval note"
                />
                <Button disabled={busy} onClick={() => void approve()}>
                  {busy ? "Approving…" : "Confirm approval"}
                </Button>
              </div>
            ) : null}

            {mode === "changes" ? (
              <div className="flex max-w-2xl flex-col gap-4">
                <p className="text-sm text-muted-foreground">
                  Select what needs work, then describe the change. This goes back to
                  your agency — it does not edit the proposal itself.
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {CHANGE_CATEGORIES.map((c) => {
                    const checked = categories.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        className={cn(
                          "flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm",
                          checked ? "border-foreground/40 bg-muted/40" : "border-border"
                        )}
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => toggleCategory(c.id)}
                          className="mt-0.5"
                        />
                        <span>
                          <span className="font-medium">{c.label}</span>
                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            {c.hint}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
                <Textarea
                  rows={5}
                  value={changeComment}
                  onChange={(e) => setChangeComment(e.target.value)}
                  placeholder="Describe what should change…"
                />
                <Button disabled={busy} onClick={() => void requestChanges()}>
                  {busy ? "Sending…" : "Send change request"}
                </Button>
              </div>
            ) : null}

            {!mode ? (
              <p className="text-sm text-muted-foreground">
                Choose Approve if everything looks right, or Request changes to send
                feedback to your agency.
              </p>
            ) : null}
          </SectionCard>
        </div>
      ) : null}

      {canDecide ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{version.title}</p>
              <p className="text-xs text-muted-foreground">
                {formatCurrency(version.totalClientPrice, version.currency)} ·{" "}
                {statusLabel[status]}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => scrollToDecision("changes")}
              >
                Request changes
              </Button>
              <Button size="sm" onClick={() => scrollToDecision("approve")}>
                Approve
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
