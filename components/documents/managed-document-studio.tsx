"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TipTapSectionEditor } from "@/components/documents/tiptap-section-editor";
import { ApiError } from "@/lib/api/client";
import {
  downloadApiManagedDocumentVersionPdf,
  exportApiManagedDocumentPdf,
  getApiManagedDocument,
  regenerateApiManagedDocumentSections,
  saveApiManagedDocumentVersion,
  type AiDocumentGenerationMeta,
  type ManagedDocumentRow,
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
import { cn } from "@/lib/utils";

type Mode = "edit" | "preview";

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

  const dirty = useMemo(() => {
    return JSON.stringify(sections) !== baseline;
  }, [sections, baseline]);

  const sectionKeys = useMemo(() => Object.keys(sections), [sections]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const next = await getApiManagedDocument(workspaceId, documentId);
      setDoc(next);
      const parsed = parseManagedSections(
        (next.currentVersion?.contentJson ?? {}) as Record<string, unknown>
      );
      // Ensure TipTap gets HTML for every section
      const withHtml: Record<string, ManagedSectionContent> = {};
      for (const [key, section] of Object.entries(parsed)) {
        withHtml[key] = {
          ...section,
          body: sectionEditorHtml(section),
        };
      }
      setSections(withHtml);
      setBaseline(JSON.stringify(withHtml));
      setActiveKey((prev) => prev && withHtml[prev] ? prev : Object.keys(withHtml)[0] ?? null);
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
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to load document");
    } finally {
      setLoading(false);
    }
  }, [workspaceId, documentId]);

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
        // Offer immediate download via version endpoint after persist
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

  async function downloadExistingPdf() {
    if (!doc?.currentVersion?.id) return;
    try {
      const dl = await downloadApiManagedDocumentVersionPdf(
        workspaceId,
        doc.id,
        doc.currentVersion.id
      );
      if (dl.url) window.open(dl.url, "_blank", "noopener,noreferrer");
      else toast.error("No download URL returned");
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "PDF download unavailable"
      );
    }
  }

  async function regenerateActiveSection() {
    if (!doc?.currentVersion?.id || !activeKey) return;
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

  if (loading && !doc) {
    return (
      <div className="rounded-lg border border-border px-4 py-8 text-sm text-muted-foreground">
        Loading document editor…
      </div>
    );
  }

  if (!doc) return null;

  const canEdit = doc.currentVersion?.status === "draft";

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

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-background shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-base font-semibold tracking-tight">
              {doc.title}
            </h2>
            {dirty ? <Badge variant="secondary">Unsaved</Badge> : null}
            <Badge variant="outline">{doc.status}</Badge>
            <Badge variant="outline">
              v{doc.currentVersion?.versionNumber ?? "—"}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {doc.referenceCode || doc.typeCode} · {doc.visibility} ·{" "}
            {doc.currentVersion?.source || "manual"}
            {!canEdit
              ? " · Sent/approved versions are read-only — save creates a new draft via versioning rules"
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
          {!canEdit ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={saving}
              onClick={() => void createRevisionDraft()}
            >
              {saving ? "Creating…" : "Revise (new draft)"}
            </Button>
          ) : (
            <Button
              size="sm"
              disabled={saving || !dirty}
              onClick={() => void saveDraft()}
            >
              {saving ? "Saving…" : "Save draft"}
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={previewingPdf || dirty}
            onClick={() => void exportPdf(false)}
          >
            {previewingPdf ? "Preparing…" : "Preview PDF"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={exporting || dirty}
            onClick={() => void exportPdf(true)}
          >
            {exporting ? "Exporting…" : "Export PDF"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void downloadExistingPdf()}
          >
            Download PDF
          </Button>
          <Button size="sm" variant="ghost" onClick={requestClose}>
            Close
          </Button>
        </div>
      </div>

      <div className="grid gap-0 lg:grid-cols-[220px_minmax(0,1fr)_260px]">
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
            <p className="text-sm text-muted-foreground">No sections available.</p>
          )}
        </main>

        {/* Right meta */}
        <aside className="border-t border-border bg-muted/20 px-3 py-3 lg:border-l lg:border-t-0">
          <div className="space-y-4 text-sm">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Document
              </p>
              <ul className="mt-1 space-y-1 text-xs text-muted-foreground">
                <li>Type: {doc.typeCode}</li>
                <li>Status: {doc.status}</li>
                <li>Visibility: {doc.visibility}</li>
                <li>
                  Template version:{" "}
                  {doc.templateVersionId
                    ? `${doc.templateVersionId.slice(0, 8)}…`
                    : "—"}
                </li>
                <li>
                  Current version: v{doc.currentVersion?.versionNumber ?? "—"} (
                  {doc.currentVersion?.status})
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
              <ul className="mt-1 max-h-40 space-y-1 overflow-y-auto text-xs text-muted-foreground">
                {(doc.versions ?? []).map((v) => (
                  <li key={v.id}>
                    v{v.versionNumber} · {v.status} · {v.source}
                    {v.id === doc.currentVersion?.id ? " · current" : ""}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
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
