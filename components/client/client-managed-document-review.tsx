"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api/client";
import {
  approveApiManagedDocumentVersion,
  downloadApiManagedDocumentVersionPdf,
  getApiClientManagedDocument,
  requestApiManagedDocumentChanges,
  type ClientManagedDocumentDetail,
} from "@/lib/api/workspace-api";
import { sectionTitle } from "@/lib/document-section-titles";
import { formatShortDate } from "@/lib/format";
import {
  htmlToPlainPreview,
  parseManagedSections,
  sectionEditorHtml,
} from "@/lib/managed-document-content";
import { isApiDataSource } from "@/lib/data-source";
import { useWorkspaceStore } from "@/lib/workspace-store";

const CHANGE_CATEGORIES = [
  "content",
  "scope",
  "technical",
  "commercial",
  "formatting",
  "other",
] as const;

type DecisionMode = "approve" | "changes" | null;

export function ClientManagedDocumentReview({
  documentId,
}: {
  documentId: string;
}) {
  const { workspaceId } = useWorkspaceStore();
  const [doc, setDoc] = useState<ClientManagedDocumentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<DecisionMode>(null);
  const [approveComment, setApproveComment] = useState("");
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [changeMessage, setChangeMessage] = useState("");
  const [changeCategory, setChangeCategory] =
    useState<(typeof CHANGE_CATEGORIES)[number]>("content");
  const [affected, setAffected] = useState<string[]>([]);
  const approveId = useId();
  const changesId = useId();

  const load = useCallback(async () => {
    if (!workspaceId || !documentId) return;
    if (!isApiDataSource()) {
      setLoading(false);
      toast.error("Managed document review requires API mode");
      return;
    }
    setLoading(true);
    try {
      const next = await getApiClientManagedDocument(workspaceId, documentId);
      setDoc(next);
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to load document"
      );
      setDoc(null);
    } finally {
      setLoading(false);
    }
  }, [workspaceId, documentId]);

  useEffect(() => {
    void load();
  }, [load]);

  const sections = useMemo(() => {
    const raw =
      (doc?.currentVersion?.contentJson as Record<string, unknown> | undefined) ??
      (doc?.contentJson as Record<string, unknown> | undefined) ??
      {};
    const parsed = parseManagedSections(raw);
    const withHtml: Record<string, string> = {};
    for (const [key, section] of Object.entries(parsed)) {
      withHtml[key] = sectionEditorHtml(section);
    }
    return withHtml;
  }, [doc]);

  const sectionKeys = useMemo(() => Object.keys(sections), [sections]);

  const canAct =
    doc?.status === "pending_client_review" &&
    doc.versionStatus === "sent" &&
    Boolean(doc.requiresClientApproval);

  async function downloadPdf() {
    if (!workspaceId || !doc?.versionId) return;
    try {
      const dl = await downloadApiManagedDocumentVersionPdf(
        workspaceId,
        doc.id,
        doc.versionId
      );
      if (dl.url) window.open(dl.url, "_blank", "noopener,noreferrer");
      else toast.error("No download URL returned");
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "PDF download unavailable"
      );
    }
  }

  async function submitChanges() {
    if (!workspaceId || !doc?.versionId) return;
    if (!changeMessage.trim()) {
      toast.error("Please describe the requested changes");
      return;
    }
    setBusy(true);
    try {
      await requestApiManagedDocumentChanges(
        workspaceId,
        doc.id,
        doc.versionId,
        {
          message: changeMessage.trim(),
          category: changeCategory,
          affectedSections: affected.length ? affected : undefined,
        }
      );
      toast.success("Change request sent");
      setMode(null);
      setChangeMessage("");
      setAffected([]);
      await load();
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Could not request changes"
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitApprove() {
    if (!workspaceId || !doc?.versionId) return;
    if (!confirmApprove) {
      toast.error("Confirm approval to continue");
      return;
    }
    setBusy(true);
    try {
      await approveApiManagedDocumentVersion(
        workspaceId,
        doc.id,
        doc.versionId,
        {
          comment: approveComment.trim() || undefined,
          confirm: true,
        }
      );
      toast.success("Document approved");
      setMode(null);
      setApproveComment("");
      setConfirmApprove(false);
      await load();
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Could not approve document"
      );
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <p className="p-6 text-sm text-muted-foreground">Loading document...</p>
    );
  }

  if (!doc) {
    return (
      <div className="flex flex-col gap-3 p-6">
        <p className="text-sm text-muted-foreground">
          Shared document not found or not available for review.
        </p>
        <Button size="sm" variant="outline" render={<Link href="/client/documents" />} nativeButton={false}>
          Back to documents
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={doc.title}
        description={`${doc.projectName} � ${doc.typeCode.replace(/_/g, " ")} � v${doc.versionNumber}`}
        actions={
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" variant="outline" render={<Link href="/client/documents" />} nativeButton={false}>
              Back
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!doc.pdfDocumentId}
              onClick={() => void downloadPdf()}
            >
              Download PDF
            </Button>
            {canAct ? (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setMode("changes");
                    setConfirmApprove(false);
                  }}
                >
                  Request changes
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setMode("approve");
                    setConfirmApprove(false);
                  }}
                >
                  Approve
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline">{doc.status}</Badge>
        <Badge variant="secondary">{doc.versionStatus}</Badge>
        {doc.sentAt ? (
          <span className="text-xs text-muted-foreground">
            Sent {formatShortDate(doc.sentAt)}
          </span>
        ) : null}
        {doc.approvedAt ? (
          <span className="text-xs text-muted-foreground">
            Approved {formatShortDate(doc.approvedAt)}
          </span>
        ) : null}
      </div>

      {(doc.clientMessage || doc.reviewInstructions) && (
        <SectionCard title="Message from your agency">
          <div className="space-y-3 text-sm">
            {doc.clientMessage ? (
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Note
                </p>
                <p className="mt-1 whitespace-pre-wrap">{doc.clientMessage}</p>
              </div>
            ) : null}
            {doc.reviewInstructions ? (
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Review instructions
                </p>
                <p className="mt-1 whitespace-pre-wrap">
                  {doc.reviewInstructions}
                </p>
              </div>
            ) : null}
          </div>
        </SectionCard>
      )}

      <SectionCard title="Document preview">
        <article className="mx-auto max-w-3xl space-y-8">
          {sectionKeys.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No section content available. Download the PDF if one was shared.
            </p>
          ) : (
            sectionKeys.map((key, index) => (
              <section key={key}>
                <h2 className="mb-3 font-serif text-xl tracking-tight">
                  {index + 1}. {sectionTitle(key)}
                </h2>
                {htmlToPlainPreview(sections[key] || "", 4) ? (
                  <div
                    className="prose prose-sm max-w-none text-foreground prose-headings:font-serif"
                    dangerouslySetInnerHTML={{ __html: sections[key] }}
                  />
                ) : (
                  <p className="text-sm italic text-muted-foreground">Empty</p>
                )}
              </section>
            ))
          )}
        </article>
      </SectionCard>

      {doc.events?.length ? (
        <SectionCard title="Review activity">
          <ul className="space-y-2 text-sm">
            {doc.events.map((ev) => (
              <li
                key={ev.id}
                className="rounded-md border border-border px-3 py-2"
              >
                <p className="font-medium capitalize">
                  {ev.eventKind.replace(/_/g, " ")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {ev.actorName || "Agency"} � {formatShortDate(ev.createdAt)}
                </p>
                {ev.message ? (
                  <p className="mt-1 whitespace-pre-wrap text-sm">
                    {ev.message}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}

      <Dialog
        open={mode === "changes"}
        onOpenChange={(open) => {
          if (!open) setMode(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md" showCloseButton>
          <DialogHeader>
            <DialogTitle>Request changes</DialogTitle>
            <DialogDescription>
              Tell your agency what needs revision. This does not edit the
              document itself.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor={changesId}>
                Message
              </label>
              <Textarea
                id={changesId}
                rows={4}
                value={changeMessage}
                onChange={(e) => setChangeMessage(e.target.value)}
                disabled={busy}
                placeholder="Describe the changes you need"
              />
            </div>
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Category</p>
              <div className="flex flex-wrap gap-1.5">
                {CHANGE_CATEGORIES.map((cat) => (
                  <Button
                    key={cat}
                    size="sm"
                    variant={changeCategory === cat ? "default" : "outline"}
                    disabled={busy}
                    onClick={() => setChangeCategory(cat)}
                  >
                    {cat}
                  </Button>
                ))}
              </div>
            </div>
            {sectionKeys.length ? (
              <div className="space-y-1.5">
                <p className="text-sm font-medium">Affected sections (optional)</p>
                <div className="flex max-h-40 flex-col gap-1 overflow-y-auto">
                  {sectionKeys.map((key) => {
                    const checked = affected.includes(key);
                    return (
                      <label
                        key={key}
                        className="flex cursor-pointer items-center gap-2 rounded-md border border-border px-2 py-1.5 text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={busy}
                          onChange={() =>
                            setAffected((prev) =>
                              checked
                                ? prev.filter((k) => k !== key)
                                : [...prev, key]
                            )
                          }
                        />
                        {sectionTitle(key)}
                      </label>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setMode(null)}
            >
              Cancel
            </Button>
            <Button
              disabled={busy || !changeMessage.trim()}
              onClick={() => void submitChanges()}
            >
              {busy ? "Sending..." : "Send request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={mode === "approve"}
        onOpenChange={(open) => {
          if (!open) {
            setMode(null);
            setConfirmApprove(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-md" showCloseButton>
          <DialogHeader>
            <DialogTitle>Approve document</DialogTitle>
            <DialogDescription>
              Approving freezes this version. Confirm that you have reviewed the
              content (and PDF if provided).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor={approveId}>
                Comment{" "}
                <span className="font-normal text-muted-foreground">
                  (optional)
                </span>
              </label>
              <Textarea
                id={approveId}
                rows={3}
                value={approveComment}
                onChange={(e) => setApproveComment(e.target.value)}
                disabled={busy}
                placeholder="Optional note to your agency"
              />
            </div>
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={confirmApprove}
                disabled={busy}
                onChange={(e) => setConfirmApprove(e.target.checked)}
              />
              <span>
                I confirm I have reviewed this document and approve version v
                {doc.versionNumber}.
              </span>
            </label>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                setMode(null);
                setConfirmApprove(false);
              }}
            >
              Cancel
            </Button>
            <Button
              disabled={busy || !confirmApprove}
              onClick={() => void submitApprove()}
            >
              {busy ? "Approving..." : "Confirm approval"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
