"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import {
  Bot,
  Check,
  FileDown,
  MessageSquareWarning,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { ProposalPreview } from "@/components/projects/detail/project-proposal-studio";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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
import {
  CHANGE_CATEGORIES,
  buildSectionRefs,
  canDecideStatus,
  composeChangeRequestComment,
  normalizeApprovalComment,
  validateChangeRequest,
} from "@/lib/client-proposal-decision";
import { isApiDataSource } from "@/lib/data-source";
import { formatCurrency, formatDate } from "@/lib/format";
import { downloadProposalPdf } from "@/lib/proposal-pdf";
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
    "Review the proposal below. Use the bar at the bottom to Approve (optional message) or Request changes.",
  revised_resent:
    "Your agency revised this proposal. Re-review below, then Approve or Request changes from the bottom bar.",
  changes_requested:
    "Feedback sent. Your agency will revise and resend — no action needed until then.",
  approved:
    "Contract baseline is locked. Your agency will continue onboarding and planning.",
  superseded: "This version was replaced by a newer proposal.",
};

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
  const { workspaceId, workspace, projects } = useWorkspaceStore();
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
  const aiInputRef = useRef<HTMLTextAreaElement | null>(null);
  const approveNoteRef = useRef<HTMLTextAreaElement | null>(null);
  const changeCommentRef = useRef<HTMLTextAreaElement | null>(null);
  const approveNoteId = useId();
  const changeCommentId = useId();
  const aiInputId = useId();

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

  useEffect(() => {
    if (!aiOpen) return;
    const t = window.setTimeout(() => {
      aiInputRef.current?.focus();
    }, 50);
    return () => window.clearTimeout(t);
  }, [aiOpen]);

  useEffect(() => {
    if (mode === "approve") {
      const t = window.setTimeout(() => approveNoteRef.current?.focus(), 40);
      return () => window.clearTimeout(t);
    }
    if (mode === "changes") {
      const t = window.setTimeout(() => changeCommentRef.current?.focus(), 40);
      return () => window.clearTimeout(t);
    }
  }, [mode]);

  const canDecide = canDecideStatus(version?.status);

  function toggleCategory(id: string) {
    setCategories((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function openDecision(next: DecisionMode) {
    setMode(next);
  }

  function closeDecision() {
    if (busy) return;
    setMode(null);
  }

  async function approve() {
    if (!workspaceId || !version) return;
    const note = normalizeApprovalComment(approveNote);
    setBusy(true);
    try {
      const next = await approveApiScopeVersion(
        workspaceId,
        version.id,
        note
      );
      setVersion(next);
      setMode(null);
      setApproveNote("");
      toast.success(
        note
          ? "Approved — your message was sent to the agency"
          : "Proposal approved — your agency has been notified"
      );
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
    const check = validateChangeRequest(categories, changeComment);
    if (!check.ok) {
      toast.error(check.error);
      return;
    }
    setBusy(true);
    try {
      const next = await requestApiScopeChanges(
        workspaceId,
        version.id,
        composeChangeRequestComment(categories, changeComment),
        buildSectionRefs(categories)
      );
      setVersion(next);
      setMode(null);
      setChangeComment("");
      setCategories([]);
      toast.success("Change request sent — your agency will revise and resend");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }

  async function askAi() {
    if (!workspaceId || !version || !aiInput.trim() || aiBusy) return;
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
        toast.message(
          "Draft loaded into Request changes (bottom bar) — review before sending"
        );
      }
      if (res.actionsBlocked) {
        toast.message(
          "AI cannot approve or edit proposals — use Approve or Request changes"
        );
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
      requestAnimationFrame(() => aiInputRef.current?.focus());
    }
  }

  if (!workspaceId && isApiDataSource()) {
    return (
      <p className="text-sm text-muted-foreground" role="status">
        Connecting to workspace…
      </p>
    );
  }

  if (loading) {
    return (
      <p className="text-sm text-muted-foreground" role="status">
        Loading proposal…
      </p>
    );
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
  const bottomPad = !canDecide
    ? undefined
    : mode
      ? "pb-[min(70vh,32rem)]"
      : "pb-24";

  return (
    <div className={cn("flex flex-col gap-5", bottomPad)}>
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
              onClick={() => {
                if (!version) return;
                try {
                  const project = projects.find(
                    (p) => p.id === version.projectId
                  );
                  downloadProposalPdf({
                    version,
                    projectName: project?.name,
                    clientName: project?.clientName,
                    agencyName: workspace?.name,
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
              <FileDown className="mr-1.5 h-3.5 w-3.5" aria-hidden />
              Download PDF
            </Button>
            <Button
              size="sm"
              variant="outline"
              aria-expanded={aiOpen}
              aria-controls="proposal-ai-drawer"
              onClick={() => setAiOpen(true)}
            >
              <Sparkles className="mr-1.5 h-3.5 w-3.5" aria-hidden />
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

      <p
        className="rounded-lg border border-border/80 bg-muted/30 px-3 py-2 text-sm text-muted-foreground"
        role="status"
      >
        {nextStepCopy[status] ?? "Review this proposal with your agency."}
      </p>

      {version.approval?.decision === "approved" ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm dark:border-emerald-900 dark:bg-emerald-950/40">
          Approved on {formatDate(version.approval.decidedAt)}.
          {version.approval.comment ? (
            <>
              {" "}
              Your message: “{version.approval.comment}”.
            </>
          ) : null}{" "}
          An immutable contract baseline was locked. Your agency will complete
          onboarding before production planning — the production plan was not
          auto-activated.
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

      <Sheet open={aiOpen} onOpenChange={setAiOpen}>
        <SheetContent
          id="proposal-ai-drawer"
          side="right"
          className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-md"
          aria-describedby={undefined}
        >
          <SheetHeader className="shrink-0 border-b border-border px-4 py-4">
            <SheetTitle>Ask about this proposal</SheetTitle>
            <SheetDescription>
              AI can explain scope, pricing and timeline, or draft change-request
              wording. It cannot approve or edit the proposal.
            </SheetDescription>
          </SheetHeader>
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-4">
            <div
              className="min-h-0 flex-1 space-y-2 overflow-y-auto rounded-lg border border-border/60 bg-muted/20 p-3 text-sm"
              role="log"
              aria-live="polite"
              aria-relevant="additions"
            >
              {aiMessages.length === 0 && !aiBusy ? (
                <p className="text-muted-foreground">
                  Try: “Explain the milestones” or “Draft a change request about
                  pricing”.
                </p>
              ) : null}
              {aiMessages.map((m, i) => (
                <div
                  key={`${m.role}-${i}`}
                  className={cn(
                    "rounded-md px-2.5 py-2",
                    m.role === "user" ? "ml-6 bg-background" : "mr-2 bg-muted/50"
                  )}
                >
                  <p className="mb-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    {m.role === "user" ? "You" : "Assistant"}
                  </p>
                  <p className="whitespace-pre-wrap">{m.text}</p>
                </div>
              ))}
              {aiBusy ? (
                <div
                  className="mr-2 rounded-md bg-muted/50 px-2.5 py-2"
                  role="status"
                  aria-live="assertive"
                >
                  <p className="mb-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    Assistant
                  </p>
                  <p className="flex items-center gap-2 text-muted-foreground">
                    <Bot className="h-3.5 w-3.5 animate-pulse" aria-hidden />
                    Thinking…
                  </p>
                </div>
              ) : null}
            </div>
            <div className="shrink-0 space-y-2">
              <label htmlFor={aiInputId} className="sr-only">
                Ask a question about this proposal
              </label>
              <Textarea
                id={aiInputId}
                ref={aiInputRef}
                rows={3}
                value={aiInput}
                onChange={(e) => setAiInput(e.target.value)}
                placeholder="Ask a question…"
                disabled={aiBusy}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    void askAi();
                  }
                }}
              />
              <Button
                className="w-full"
                disabled={aiBusy || !aiInput.trim()}
                aria-busy={aiBusy}
                onClick={() => void askAi()}
              >
                <Bot className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                {aiBusy ? "Thinking…" : "Ask"}
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {canDecide ? (
        <div
          className="fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-background/95 shadow-[0_-8px_30px_rgba(0,0,0,0.06)] backdrop-blur supports-[backdrop-filter]:bg-background/90"
          role="region"
          aria-label="Proposal decision"
        >
          <div className="mx-auto w-full max-w-5xl">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{version.title}</p>
                <p className="text-xs text-muted-foreground">
                  {formatCurrency(version.totalClientPrice, version.currency)} ·{" "}
                  {statusLabel[status]}
                </p>
              </div>
              {mode === null ? (
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full sm:w-auto"
                    aria-expanded={false}
                    onClick={() => openDecision("changes")}
                  >
                    <MessageSquareWarning className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                    Request changes
                  </Button>
                  <Button
                    size="sm"
                    className="w-full sm:w-auto"
                    aria-expanded={false}
                    onClick={() => openDecision("approve")}
                  >
                    <Check className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                    Approve
                  </Button>
                </div>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={closeDecision}
                  disabled={busy}
                  aria-label="Close decision panel"
                >
                  <X className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                  Close
                </Button>
              )}
            </div>

            {mode === "approve" ? (
              <div
                className="max-h-[min(55vh,28rem)] space-y-3 overflow-y-auto border-t border-border/70 px-4 py-4"
                role="form"
                aria-label="Approve proposal"
              >
                <div>
                  <p className="text-sm font-medium">Approve this proposal</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    This notifies your agency that you are ready. Approving locks
                    an immutable contract baseline. Message is optional.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor={approveNoteId} className="text-sm font-medium">
                    Message to your agency{" "}
                    <span className="font-normal text-muted-foreground">
                      (optional)
                    </span>
                  </label>
                  <Textarea
                    id={approveNoteId}
                    ref={approveNoteRef}
                    rows={3}
                    value={approveNote}
                    onChange={(e) => setApproveNote(e.target.value)}
                    placeholder="e.g. Looks good — ready to proceed"
                    disabled={busy}
                  />
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                  <Button
                    variant="outline"
                    className="w-full sm:w-auto"
                    disabled={busy}
                    onClick={closeDecision}
                  >
                    Cancel
                  </Button>
                  <Button
                    className="w-full sm:w-auto"
                    disabled={busy}
                    aria-busy={busy}
                    onClick={() => void approve()}
                  >
                    <Check className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                    {busy ? "Approving…" : "Confirm approval"}
                  </Button>
                </div>
              </div>
            ) : null}

            {mode === "changes" ? (
              <div
                className="max-h-[min(65vh,34rem)] space-y-4 overflow-y-auto border-t border-border/70 px-4 py-4"
                role="form"
                aria-label="Request changes"
              >
                <div>
                  <p className="text-sm font-medium">Request changes</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Select what needs work and describe the change. Your agency
                    will revise and resend — this does not edit the proposal
                    itself.
                  </p>
                </div>
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">
                    Categories <span className="text-destructive">*</span>
                  </legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {CHANGE_CATEGORIES.map((c) => {
                      const checked = categories.includes(c.id);
                      return (
                        <label
                          key={c.id}
                          className={cn(
                            "flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm",
                            checked
                              ? "border-foreground/40 bg-muted/40"
                              : "border-border"
                          )}
                        >
                          <Checkbox
                            checked={checked}
                            onCheckedChange={() => toggleCategory(c.id)}
                            className="mt-0.5"
                            aria-label={c.label}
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
                </fieldset>
                <div className="space-y-1.5">
                  <label htmlFor={changeCommentId} className="text-sm font-medium">
                    Feedback <span className="text-destructive">*</span>
                  </label>
                  <Textarea
                    id={changeCommentId}
                    ref={changeCommentRef}
                    rows={4}
                    value={changeComment}
                    onChange={(e) => setChangeComment(e.target.value)}
                    placeholder="Describe what should change…"
                    disabled={busy}
                    required
                    aria-required
                  />
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                  <Button
                    variant="outline"
                    className="w-full sm:w-auto"
                    disabled={busy}
                    onClick={closeDecision}
                  >
                    Cancel
                  </Button>
                  <Button
                    className="w-full sm:w-auto"
                    disabled={busy}
                    aria-busy={busy}
                    onClick={() => void requestChanges()}
                  >
                    <MessageSquareWarning
                      className="mr-1.5 h-3.5 w-3.5"
                      aria-hidden
                    />
                    {busy ? "Sending…" : "Send change request"}
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
