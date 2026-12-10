"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { TipTapSectionEditor } from "@/components/documents/tiptap-section-editor";
import { ApiError } from "@/lib/api/client";
import {
  downloadApiManagedDocumentVersionPdf,
  exportApiManagedDocumentPdf,
  getApiManagedDocument,
  listApiManagedDocumentReviewEvents,
  markApiManagedDocumentReadyToSend,
  regenerateApiManagedDocumentSections,
  requestApiManagedDocumentInternalChanges,
  saveApiManagedDocumentVersion,
  sendApiManagedDocumentClient,
  sendApiManagedDocumentInternal,
  type AiDocumentGenerationMeta,
  type ManagedDocumentReviewEvent,
  type ManagedDocumentRow,
  type ManagedDocumentVersionSummary,
} from "@/lib/api/workspace-api";
import {
  collectAdminEditedKeys,
  htmlToPlainPreview,
  normalizeSectionHtml,
  parseManagedSections,
  sectionEditorHtml,
  type ManagedSectionContent,
} from "@/lib/managed-document-content";
import { sectionTitle } from "@/lib/document-section-titles";
import { formatShortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/lib/workspace-store";

type Mode = "edit" | "preview";
type NotesDialogKind = "internal-submit" | "internal-changes" | "ready-to-send" | null;

type ManagedDocumentStudioProps = {
  workspaceId: string;
  documentId: string;
  onClose: () => void;
  generationMeta?: AiDocumentGenerationMeta | null;
};

export function ManagedDocumentStudio({
  workspaceId,
  documentId,
  onClose,
  generationMeta = null,
}: ManagedDocumentStudioProps) {
  const { projects } = useWorkspaceStore();
  const [doc, setDoc] = useState<ManagedDocumentRow | null>(null);
  const [sections, setSections] = useState<Record<string, ManagedSectionContent>>(
    {}
  );
  const [baseline, setBaseline] = useState("");
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("edit");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [previewingPdf, setPreviewingPdf] = useState(false);
  const [meta, setMeta] = useState<AiDocumentGenerationMeta | null>(
    generationMeta
  );
  const [regenBusy, setRegenBusy] = useState(false);
  const [workflowBusy, setWorkflowBusy] = useState(false);
  const [reviewEvents, setReviewEvents] = useState<ManagedDocumentReviewEvent[]>(
    []
  );
  const [viewingVersionId, setViewingVersionId] = useState<string | null>(null);
  const [notesDialog, setNotesDialog] = useState<NotesDialogKind>(null);
  const [notesText, setNotesText] = useState("");
  const [sendOpen, setSendOpen] = useState(false);
  const [sendMessage, setSendMessage] = useState("");
  const [sendInstructions, setSendInstructions] = useState("");
  const [requiresApproval, setRequiresApproval] = useState(true);
  const [pdfReviewed, setPdfReviewed] = useState(false);

  const dirty = useMemo(() => {
    return JSON.stringify(sections) !== baseline;
  }, [sections, baseline]);

  const sectionKeys = useMemo(() => Object.keys(sections), [sections]);

  const project = useMemo(
    () => projects.find((p) => p.id === doc?.projectId) ?? null,
    [projects, doc?.projectId]
  );

  const viewingOlder =
    Boolean(viewingVersionId) &&
    viewingVersionId !== doc?.currentVersion?.id;

  const canEdit =
    !viewingOlder && doc?.currentVersion?.status === "draft";

  const applyContent = useCallback(
    (contentJson: Record<string, unknown>, preferKey?: string | null) => {
      const parsed = parseManagedSections(contentJson);
      const withHtml: Record<string, ManagedSectionContent> = {};
      for (const [key, section] of Object.entries(parsed)) {
        withHtml[key] = {
          ...section,
          body: sectionEditorHtml(section),
        };
      }
      setSections(withHtml);
      setBaseline(JSON.stringify(withHtml));
      setActiveKey((prev) => {
        if (preferKey && withHtml[preferKey]) return preferKey;
        if (prev && withHtml[prev]) return prev;
        return Object.keys(withHtml)[0] ?? null;
      });
    },
    []
  );

  const loadReviewEvents = useCallback(async () => {
    try {
      const events = await listApiManagedDocumentReviewEvents(
        workspaceId,
        documentId
      );
      setReviewEvents(events);
    } catch {
      setReviewEvents([]);
    }
  }, [workspaceId, documentId]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const next = await getApiManagedDocument(workspaceId, documentId);
      setDoc(next);
      setViewingVersionId(next.currentVersion?.id ?? null);
      applyContent(
        (next.currentVersion?.contentJson ?? {}) as Record<string, unknown>
      );
      if (next.currentVersion?.aiAssumptions?.length) {
        setMeta((prev) =>
          prev ?? {
            usedContext: [],
            missingInformation: [],
            assumptions: next.currentVersion?.aiAssumptions ?? [],
            contradictions: [],
            warnings: [],
          }
        );
      }
      void loadReviewEvents();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to load document");
    } finally {
      setLoading(false);
    }
  }, [workspaceId, documentId, applyContent, loadReviewEvents]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  function requestClose() {
    if (dirty) {
      const ok = window.confirm(
        "You have unsaved changes. Leave without saving?"
      );
      if (!ok) return;
    }
    onClose();
  }

  function updateSectionHtml(key: string, html: string) {
    setSections((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        body: html,
        adminEdited: true,
        source: "admin",
      },
    }));
  }

  async function saveDraft() {
    if (!doc) return;
    setSaving(true);
    try {
      const contentJson: Record<string, ManagedSectionContent> = {};
      for (const [key, section] of Object.entries(sections)) {
        contentJson[key] = {
          ...section,
          body: normalizeSectionHtml(section.body) || section.body,
          adminEdited: Boolean(section.adminEdited),
          source: section.adminEdited ? "admin" : section.source || "manual",
        };
      }
      await saveApiManagedDocumentVersion(workspaceId, doc.id, {
        contentJson: contentJson as unknown as Record<string, unknown>,
        adminEditedSections: collectAdminEditedKeys(contentJson),
      });
      toast.success("Draft saved");
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function exportPdf(persist: boolean) {
    if (!doc) return;
    if (dirty) {
      toast.error("Save the draft before exporting PDF");
      return;
    }
    if (persist) setExporting(true);
    else setPreviewingPdf(true);
    try {
      const result = await exportApiManagedDocumentPdf(workspaceId, doc.id, {
        versionId: doc.currentVersion?.id,
        persist,
      });
      if (!persist && result.base64) {
        const blob = b64ToBlob(result.base64, "application/pdf");
        const url = URL.createObjectURL(blob);
        window.open(url, "_blank", "noopener,noreferrer");
        toast.success("PDF preview opened");
        return;
      }
      toast.success("PDF exported and stored");
      await load();
      if (result.documentId) {
        try {
          const dl = await downloadApiManagedDocumentVersionPdf(
            workspaceId,
            doc.id,
            result.versionId || doc.currentVersion!.id
          );
          if (dl.url) window.open(dl.url, "_blank", "noopener,noreferrer");
        } catch {
          /* stored; download can be retried from history */
        }
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "PDF export failed");
    } finally {
      setExporting(false);
      setPreviewingPdf(false);
    }
  }

  async function downloadVersionPdf(versionId: string) {
    if (!doc) return;
    try {
      const dl = await downloadApiManagedDocumentVersionPdf(
        workspaceId,
        doc.id,
        versionId
      );
      if (dl.url) window.open(dl.url, "_blank", "noopener,noreferrer");
      else toast.error("No download URL returned");
      return true;
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "PDF download unavailable"
      );
      return false;
    }
  }

  async function regenerateActiveSection() {
    if (!doc?.currentVersion?.id || !activeKey || viewingOlder) return;
    const isAdmin = sections[activeKey]?.adminEdited;
    let replaceAdminEdited = false;
    if (isAdmin) {
      const ok = window.confirm(
        `Section "${sectionTitle(activeKey)}" was admin-edited. Replace with AI?`
      );
      if (!ok) return;
      replaceAdminEdited = true;
    }
    setRegenBusy(true);
    try {
      const result = await regenerateApiManagedDocumentSections(
        workspaceId,
        doc.id,
        doc.currentVersion.id,
        { sectionKeys: [activeKey], replaceAdminEdited }
      );
      setMeta(result.generationMeta);
      toast.success("Section regenerated");
      await load();
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Section regeneration failed"
      );
    } finally {
      setRegenBusy(false);
    }
  }

  async function createRevisionDraft() {
    if (!doc?.currentVersion) return;
    setSaving(true);
    try {
      const contentJson = doc.currentVersion.contentJson ?? {};
      await saveApiManagedDocumentVersion(workspaceId, doc.id, {
        contentJson,
        createNewVersion: true,
        adminEditedSections: doc.currentVersion.adminEditedSections ?? [],
      });
      toast.success("New draft revision created");
      await load();
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Could not create revision"
      );
    } finally {
      setSaving(false);
    }
  }

  function openVersion(version: ManagedDocumentVersionSummary) {
    if (!doc) return;
    if (dirty && version.id !== viewingVersionId) {
      const ok = window.confirm(
        "You have unsaved changes. Discard them and open this version?"
      );
      if (!ok) return;
    }
    setViewingVersionId(version.id);
    if (version.id === doc.currentVersion?.id) {
      applyContent(
        (doc.currentVersion.contentJson ?? {}) as Record<string, unknown>,
        activeKey
      );
      setMode("edit");
      return;
    }
    if (version.contentJson) {
      applyContent(version.contentJson as Record<string, unknown>);
      setMode("preview");
      toast.message(`Viewing v${version.versionNumber} (read-only)`);
      return;
    }
    // History list usually has no content payload.
    setSections({});
    setBaseline(JSON.stringify({}));
    setActiveKey(null);
    setMode("preview");
    toast.message(
      `v${version.versionNumber} metadata only. Download the PDF if exported, or select the current version to edit.`
    );
  }

  function openNotesDialog(kind: Exclude<NotesDialogKind, null>) {
    if (dirty) {
      toast.error("Save or discard unsaved changes before continuing");
      return;
    }
    setNotesText("");
    setNotesDialog(kind);
  }

  function openSendDialog() {
    if (!doc?.currentVersion) return;
    if (dirty) {
      toast.error("Save or discard unsaved changes before sending");
      return;
    }
    if (!doc.currentVersion.pdfDocumentId) {
      toast.error("Export a PDF for this version before sending to the client");
      return;
    }
    setSendMessage(doc.currentVersion.clientMessage ?? "");
    setSendInstructions(doc.currentVersion.reviewInstructions ?? "");
    setRequiresApproval(
      doc.currentVersion.requiresClientApproval ??
        doc.requiresClientReview ??
        true
    );
    setPdfReviewed(false);
    setSendOpen(true);
  }

  async function runNotesAction() {
    if (!doc?.currentVersion?.id || !notesDialog) return;
    if (notesDialog === "internal-changes" && !notesText.trim()) {
      toast.error("Notes are required");
      return;
    }
    setWorkflowBusy(true);
    try {
      if (notesDialog === "internal-submit") {
        await sendApiManagedDocumentInternal(
          workspaceId,
          doc.id,
          doc.currentVersion.id,
          { notes: notesText.trim() || undefined }
        );
        toast.success("Submitted for internal review");
      } else if (notesDialog === "internal-changes") {
        await requestApiManagedDocumentInternalChanges(
          workspaceId,
          doc.id,
          doc.currentVersion.id,
          { notes: notesText.trim() }
        );
        toast.success("Returned to draft for internal changes");
      } else if (notesDialog === "ready-to-send") {
        await markApiManagedDocumentReadyToSend(
          workspaceId,
          doc.id,
          doc.currentVersion.id,
          { notes: notesText.trim() || undefined }
        );
        toast.success("Marked ready to send");
      }
      setNotesDialog(null);
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Action failed");
    } finally {
      setWorkflowBusy(false);
    }
  }

  async function confirmSendClient() {
    if (!doc?.currentVersion?.id) return;
    if (!pdfReviewed) {
      toast.error("Preview or download the PDF before sending");
      return;
    }
    setWorkflowBusy(true);
    try {
      await sendApiManagedDocumentClient(
        workspaceId,
        doc.id,
        doc.currentVersion.id,
        {
          message: sendMessage.trim() || undefined,
          reviewInstructions: sendInstructions.trim() || undefined,
          requiresClientApproval: requiresApproval,
        }
      );
      toast.success("Document sent to client");
      setSendOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Send failed");
    } finally {
      setWorkflowBusy(false);
    }
  }

  if (loading && !doc) {
    return (
      <div className="rounded-lg border border-border px-4 py-8 text-sm text-muted-foreground">
        Loading document editor…
      </div>
    );
  }

  if (!doc) return null;

  const status = doc.status;
  const showSubmitInternal =
    status === "draft" ||
    status === "revised" ||
    status === "changes_requested";
  const showInternalReviewActions = status === "internal_review";
  const showMarkReady =
    status === "internal_review" ||
    status === "draft" ||
    status === "revised";
  const showSendClient =
    status === "ready_to_send" ||
    status === "revised" ||
    status === "pending_client_review";

  const nextHint = (() => {
    if (dirty) return "Save your changes, then export a PDF before sending.";
    if (!doc.currentVersion?.pdfDocumentId) {
      return "Next: Export PDF, then continue the review / send steps.";
    }
    if (showSubmitInternal) {
      return "Next: Submit for internal review (or Mark ready to send).";
    }
    if (showMarkReady && status === "internal_review") {
      return "Next: Mark ready to send, then Send to Client.";
    }
    if (showSendClient) return "Next: Send to Client when the PDF looks right.";
    if (status === "pending_client_review") {
      return "Waiting on the client — you can resend after a new revision.";
    }
    if (status === "approved") return "Approved — revise to create a new draft if needed.";
    return `Status: ${status}`;
  })();

  const primaryWorkflow = (() => {
    if (showSendClient && status === "ready_to_send") {
      return {
        label: "Send to Client",
        onClick: openSendDialog,
        variant: "default" as const,
      };
    }
    if (showMarkReady && status === "internal_review") {
      return {
        label: "Mark ready to send",
        onClick: () => openNotesDialog("ready-to-send"),
        variant: "default" as const,
      };
    }
    if (showSubmitInternal) {
      return {
        label: "Submit for internal review",
        onClick: () => openNotesDialog("internal-submit"),
        variant: "default" as const,
      };
    }
    if (showSendClient) {
      return {
        label: "Send to Client",
        onClick: openSendDialog,
        variant: "default" as const,
      };
    }
    return null;
  })();

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-background shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-base font-semibold tracking-tight">
              {doc.title}
            </h2>
            {dirty ? <Badge variant="secondary">Unsaved</Badge> : null}
            {viewingOlder ? <Badge variant="secondary">Read-only version</Badge> : null}
            <Badge variant="outline">{doc.status}</Badge>
            <Badge variant="outline">
              v{doc.currentVersion?.versionNumber ?? "—"}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {doc.referenceCode || doc.typeCode}
            {!canEdit
              ? " · Sent/approved versions are read-only — Revise creates a new draft"
              : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant={mode === "edit" ? "default" : "outline"}
            onClick={() => setMode("edit")}
          >
            Edit
          </Button>
          <Button
            size="sm"
            variant={mode === "preview" ? "default" : "outline"}
            onClick={() => setMode("preview")}
          >
            Preview
          </Button>
          {!canEdit && !viewingOlder ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={saving}
              onClick={() => void createRevisionDraft()}
            >
              {saving ? "Creating…" : "Revise"}
            </Button>
          ) : canEdit ? (
            <Button
              size="sm"
              disabled={saving || !dirty}
              onClick={() => void saveDraft()}
            >
              {saving ? "Saving…" : "Save draft"}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            disabled={exporting || dirty || viewingOlder}
            onClick={() => void exportPdf(true)}
          >
            {exporting ? "Exporting…" : "Export PDF"}
          </Button>
          <details className="relative">
            <summary className="cursor-pointer list-none rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted">
              More
            </summary>
            <div className="absolute right-0 z-20 mt-1 flex min-w-[10rem] flex-col gap-1 rounded-md border border-border bg-background p-1 shadow-md">
              <Button
                size="sm"
                variant="ghost"
                className="justify-start"
                disabled={previewingPdf || dirty || viewingOlder}
                onClick={() => void exportPdf(false)}
              >
                {previewingPdf ? "Preparing…" : "Preview PDF"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="justify-start"
                disabled={!doc.currentVersion?.id}
                onClick={() =>
                  void downloadVersionPdf(
                    viewingVersionId || doc.currentVersion!.id
                  )
                }
              >
                Download PDF
              </Button>
            </div>
          </details>
          <Button size="sm" variant="ghost" onClick={requestClose}>
            Back
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-muted/30 px-4 py-2">
        <p className="min-w-0 flex-1 text-xs text-muted-foreground">{nextHint}</p>
        {primaryWorkflow ? (
          <Button
            size="sm"
            variant={primaryWorkflow.variant}
            disabled={workflowBusy || dirty || viewingOlder}
            onClick={primaryWorkflow.onClick}
          >
            {primaryWorkflow.label}
          </Button>
        ) : null}
        {showInternalReviewActions ? (
          <Button
            size="sm"
            variant="outline"
            disabled={workflowBusy || dirty || viewingOlder}
            onClick={() => openNotesDialog("internal-changes")}
          >
            Request internal changes
          </Button>
        ) : null}
        {showMarkReady && status !== "internal_review" ? (
          <Button
            size="sm"
            variant="outline"
            disabled={workflowBusy || dirty || viewingOlder}
            onClick={() => openNotesDialog("ready-to-send")}
          >
            Mark ready to send
          </Button>
        ) : null}
        {showSendClient && status !== "ready_to_send" ? (
          <Button
            size="sm"
            variant="outline"
            disabled={workflowBusy || dirty || viewingOlder}
            onClick={openSendDialog}
          >
            Send to Client
          </Button>
        ) : null}
      </div>

      <div className="grid gap-0 lg:grid-cols-[220px_minmax(0,1fr)_280px]">
        {/* Left nav */}
        <aside className="border-b border-border lg:border-b-0 lg:border-r">
          <div className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Sections
          </div>
          <ul className="max-h-[50vh] overflow-y-auto pb-3 lg:max-h-[70vh]">
            {sectionKeys.map((key) => {
              const section = sections[key];
              const empty = !htmlToPlainPreview(section?.body || "", 8);
              return (
                <li key={key}>
                  <button
                    type="button"
                    className={cn(
                      "flex w-full items-start gap-2 px-3 py-2 text-left text-sm hover:bg-muted/50",
                      activeKey === key && "bg-muted"
                    )}
                    onClick={() => {
                      setActiveKey(key);
                      setMode("edit");
                    }}
                  >
                    <span
                      className={cn(
                        "mt-1 h-2 w-2 shrink-0 rounded-full",
                        empty
                          ? "bg-amber-400"
                          : section?.adminEdited
                            ? "bg-sky-500"
                            : "bg-emerald-500"
                      )}
                    />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {sectionTitle(key)}
                      </span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {section?.adminEdited
                          ? "Admin edited"
                          : section?.source === "ai"
                            ? "AI generated"
                            : "Manual"}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Center */}
        <main className="min-w-0 px-4 py-4">
          {mode === "preview" ? (
            <article className="mx-auto max-w-3xl">
              <header className="mb-8 border-b border-border pb-4">
                <p className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
                  {doc.typeCode.replace(/_/g, " ")}
                </p>
                <h1 className="mt-1 font-serif text-3xl tracking-tight text-foreground">
                  {doc.title}
                </h1>
                <p className="mt-2 text-sm text-muted-foreground">
                  {doc.referenceCode} · Version{" "}
                  {doc.currentVersion?.versionNumber} · {doc.status}
                </p>
                {doc.status === "draft" ||
                doc.currentVersion?.status === "draft" ? (
                  <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">
                    DRAFT — for review. Not approved or signed.
                  </p>
                ) : null}
              </header>
              <div className="space-y-8">
                {sectionKeys.map((key, index) => (
                  <section key={key} id={`section-${key}`}>
                    <h2 className="mb-3 font-serif text-xl tracking-tight">
                      {index + 1}. {sectionTitle(key)}
                    </h2>
                    <div
                      className="prose prose-sm max-w-none text-foreground prose-headings:font-serif prose-a:text-sky-700"
                      dangerouslySetInnerHTML={{
                        __html: sections[key]?.body || "<p><em>Empty</em></p>",
                      }}
                    />
                  </section>
                ))}
              </div>
            </article>
          ) : activeKey && sections[activeKey] ? (
            <div className="mx-auto max-w-3xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif text-xl tracking-tight">
                    {sectionTitle(activeKey)}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {sections[activeKey].adminEdited
                      ? "Admin edited"
                      : sections[activeKey].source === "ai"
                        ? "AI generated"
                        : "Manual"}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={regenBusy || !canEdit}
                  onClick={() => void regenerateActiveSection()}
                >
                  {regenBusy ? "Regenerating…" : "Regenerate section"}
                </Button>
              </div>
              <TipTapSectionEditor
                sectionKey={activeKey}
                html={sections[activeKey].body}
                editable={Boolean(canEdit)}
                onChange={(html) => updateSectionHtml(activeKey, html)}
              />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {viewingOlder
                ? "Section content is not loaded for this historical version. Use PDF download or select the current version."
                : "No sections available."}
            </p>
          )}
        </main>

        {/* Right meta — collapsed by default on small screens */}
        <aside className="border-t border-border bg-muted/20 px-3 py-3 lg:border-l lg:border-t-0">
          <details className="group" open>
            <summary className="cursor-pointer list-none text-xs font-semibold uppercase tracking-wide text-muted-foreground marker:content-none lg:cursor-default">
              Details
            </summary>
          <div className="mt-3 space-y-4 text-sm">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Document
              </p>
              <ul className="mt-1 space-y-1 text-xs text-muted-foreground">
                <li>Type: {doc.typeCode}</li>
                <li>Status: {doc.status}</li>
                <li>Visibility: {doc.visibility}</li>
                {project ? <li>Project: {project.name}</li> : null}
                {project?.clientName ? (
                  <li>Client: {project.clientName}</li>
                ) : null}
                <li>
                  Current version: v{doc.currentVersion?.versionNumber ?? "—"} (
                  {doc.currentVersion?.status})
                </li>
                <li>
                  PDF:{" "}
                  {doc.currentVersion?.pdfDocumentId
                    ? "Exported"
                    : "Not exported"}
                </li>
              </ul>
            </div>

            {meta?.missingInformation?.length ? (
              <MetaList
                title="Missing information"
                items={meta.missingInformation}
                tone="amber"
              />
            ) : null}
            {meta?.assumptions?.length ? (
              <MetaList title="Assumptions" items={meta.assumptions} tone="sky" />
            ) : null}
            {meta?.warnings?.length ? (
              <MetaList title="Warnings" items={meta.warnings} tone="amber" />
            ) : null}
            {meta?.contradictions?.length ? (
              <MetaList
                title="Contradictions"
                items={meta.contradictions}
                tone="rose"
              />
            ) : null}

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Version history
              </p>
              <ul className="mt-1 max-h-48 space-y-1.5 overflow-y-auto text-xs">
                {(doc.versions ?? []).length === 0 ? (
                  <li className="text-muted-foreground">No versions yet.</li>
                ) : (
                  (doc.versions ?? []).map((v) => {
                    const selected = v.id === viewingVersionId;
                    const isCurrent = v.id === doc.currentVersion?.id;
                    return (
                      <li
                        key={v.id}
                        className={cn(
                          "rounded-md border border-transparent px-2 py-1.5",
                          selected && "border-border bg-background"
                        )}
                      >
                        <button
                          type="button"
                          className="w-full text-left"
                          onClick={() => openVersion(v)}
                        >
                          <span className="font-medium text-foreground">
                            v{v.versionNumber}
                          </span>{" "}
                          <span className="text-muted-foreground">
                            · {v.status}
                            {isCurrent ? " · current" : ""}
                          </span>
                          <span className="mt-0.5 block text-[11px] text-muted-foreground">
                            {formatShortDate(v.createdAt)}
                            {v.sentAt
                              ? ` · sent ${formatShortDate(v.sentAt)}`
                              : ""}
                            {v.approvedAt
                              ? ` · approved ${formatShortDate(v.approvedAt)}`
                              : ""}
                          </span>
                        </button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="mt-1 h-7 px-2 text-[11px]"
                          onClick={() => void downloadVersionPdf(v.id)}
                        >
                          PDF
                        </Button>
                      </li>
                    );
                  })
                )}
              </ul>
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Review events
              </p>
              <ul className="mt-1 max-h-56 space-y-2 overflow-y-auto text-xs">
                {reviewEvents.length === 0 ? (
                  <li className="text-muted-foreground">No review activity yet.</li>
                ) : (
                  reviewEvents.map((ev) => (
                    <li
                      key={ev.id}
                      className="rounded-md border border-border/70 bg-background/70 px-2 py-1.5"
                    >
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="font-medium text-foreground">
                          {formatEventKind(ev.eventKind)}
                        </span>
                        {ev.isInternal ? (
                          <Badge variant="secondary" className="text-[10px]">
                            Internal
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px]">
                            Client
                          </Badge>
                        )}
                      </div>
                      <p className="mt-0.5 text-muted-foreground">
                        {ev.actorName || "Unknown"} ·{" "}
                        {formatShortDate(ev.createdAt)}
                      </p>
                      {ev.message ? (
                        <p className="mt-1 whitespace-pre-wrap text-foreground/90">
                          {ev.message}
                        </p>
                      ) : null}
                      {ev.changeCategory ? (
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          Category: {ev.changeCategory}
                        </p>
                      ) : null}
                    </li>
                  ))
                )}
              </ul>
            </div>
          </div>
          </details>
        </aside>
      </div>

      {/* Notes dialog for internal workflow */}
      <Dialog
        open={notesDialog !== null}
        onOpenChange={(open) => {
          if (!open) setNotesDialog(null);
        }}
      >
        <DialogContent className="sm:max-w-md" showCloseButton>
          <DialogHeader>
            <DialogTitle>
              {notesDialog === "internal-submit"
                ? "Submit for internal review"
                : notesDialog === "internal-changes"
                  ? "Request internal changes"
                  : "Mark ready to send"}
            </DialogTitle>
            <DialogDescription>
              {notesDialog === "internal-changes"
                ? "Describe what needs to change. The document returns to draft."
                : "Optional notes are stored on the review timeline."}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={4}
            value={notesText}
            onChange={(e) => setNotesText(e.target.value)}
            placeholder={
              notesDialog === "internal-changes"
                ? "Required revision notes…"
                : "Optional notes…"
            }
            disabled={workflowBusy}
          />
          <DialogFooter>
            <Button
              variant="outline"
              disabled={workflowBusy}
              onClick={() => setNotesDialog(null)}
            >
              Cancel
            </Button>
            <Button
              disabled={
                workflowBusy ||
                (notesDialog === "internal-changes" && !notesText.trim())
              }
              onClick={() => void runNotesAction()}
            >
              {workflowBusy ? "Working…" : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Send to client confirmation */}
      <Dialog
        open={sendOpen}
        onOpenChange={(open) => {
          if (!open) setSendOpen(false);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" showCloseButton>
          <DialogHeader>
            <DialogTitle>Send to client</DialogTitle>
            <DialogDescription>
              Confirm the version and PDF before sharing. The client will be
              notified when a primary contact exists.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <dl className="grid gap-1.5 rounded-md border border-border bg-muted/20 px-3 py-2 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">Title</dt>
                <dd className="font-medium">{doc.title}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">Type</dt>
                <dd>{doc.typeCode}</dd>
              </div>
              {project ? (
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Project</dt>
                  <dd>{project.name}</dd>
                </div>
              ) : null}
              {project?.clientName ? (
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Client</dt>
                  <dd>{project.clientName}</dd>
                </div>
              ) : null}
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">Version</dt>
                <dd>v{doc.currentVersion?.versionNumber}</dd>
              </div>
            </dl>

            <div className="flex flex-wrap gap-1.5">
              <Button
                size="sm"
                variant="outline"
                disabled={previewingPdf}
                onClick={() => {
                  void (async () => {
                    await exportPdf(false);
                    setPdfReviewed(true);
                  })();
                }}
              >
                Preview PDF
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  void (async () => {
                    const ok = await downloadVersionPdf(
                      doc.currentVersion!.id
                    );
                    if (ok) setPdfReviewed(true);
                  })();
                }}
              >
                Download PDF
              </Button>
              {pdfReviewed ? (
                <Badge variant="secondary">PDF reviewed</Badge>
              ) : (
                <Badge variant="outline">Preview or download required</Badge>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="send-message">
                Message to client{" "}
                <span className="font-normal text-muted-foreground">
                  (optional)
                </span>
              </label>
              <Textarea
                id="send-message"
                rows={3}
                value={sendMessage}
                onChange={(e) => setSendMessage(e.target.value)}
                disabled={workflowBusy}
                placeholder="Short note accompanying the shared document"
              />
            </div>
            <div className="space-y-1.5">
              <label
                className="text-sm font-medium"
                htmlFor="send-instructions"
              >
                Review instructions{" "}
                <span className="font-normal text-muted-foreground">
                  (optional)
                </span>
              </label>
              <Textarea
                id="send-instructions"
                rows={3}
                value={sendInstructions}
                onChange={(e) => setSendInstructions(e.target.value)}
                disabled={workflowBusy}
                placeholder="What should the client focus on?"
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <Checkbox
                checked={requiresApproval}
                onCheckedChange={(v) => setRequiresApproval(v === true)}
                disabled={workflowBusy}
              />
              Requires client approval
            </label>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={workflowBusy}
              onClick={() => setSendOpen(false)}
            >
              Cancel
            </Button>
            <Button
              disabled={workflowBusy || !pdfReviewed}
              onClick={() => void confirmSendClient()}
            >
              {workflowBusy ? "Sending…" : "Confirm send"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function formatEventKind(kind: string) {
  return kind.replace(/_/g, " ");
}

function MetaList({
  title,
  items,
  tone,
}: {
  title: string;
  items: string[];
  tone: "amber" | "sky" | "rose";
}) {
  const tones = {
    amber: "border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-100",
    sky: "border-sky-200 bg-sky-50 text-sky-950 dark:border-sky-900/40 dark:bg-sky-950/30 dark:text-sky-100",
    rose: "border-rose-200 bg-rose-50 text-rose-950 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-100",
  };
  return (
    <div className={cn("rounded-md border px-2.5 py-2", tones[tone])}>
      <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">
        {title}
      </p>
      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
        {items.slice(0, 8).map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function b64ToBlob(base64: string, contentType: string) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: contentType });
}
