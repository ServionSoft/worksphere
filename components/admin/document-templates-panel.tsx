"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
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
import { ApiError } from "@/lib/api/client";
import {
  duplicateApiDocumentTemplate,
  getApiDocumentTemplate,
  listApiDocumentTemplates,
  patchApiDocumentTemplate,
  seedApiSystemDocumentTemplates,
  type DocumentTemplateDetail,
  type DocumentTemplateRow,
  type DocumentTemplateSection,
} from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import { useWorkspaceStore } from "@/lib/workspace-store";

const CATEGORY_LABELS: Record<string, string> = {
  client_engagement: "Client engagement",
  scope_contract: "Scope & contract",
  requirements_technical: "Requirements & technical",
  delivery_closure: "Delivery & closure",
};

function pickViewVersion(detail: DocumentTemplateDetail) {
  const versions = detail.versions ?? [];
  if (detail.currentVersionId) {
    const current = versions.find((v) => v.id === detail.currentVersionId);
    if (current) return current;
  }
  const published = versions.find((v) => v.status === "published");
  if (published) return published;
  return versions[0] ?? null;
}

function sectionsFromDetail(detail: DocumentTemplateDetail): DocumentTemplateSection[] {
  const version = pickViewVersion(detail);
  const raw = version?.schemaJson?.sections;
  if (!Array.isArray(raw)) return [];
  return raw.map((s) => ({
    key: String(s.key ?? ""),
    title: String(s.title ?? s.key ?? "Section"),
    required: Boolean(s.required),
    help: s.help ? String(s.help) : undefined,
    fieldType: s.fieldType ? String(s.fieldType) : undefined,
  }));
}

export function DocumentTemplatesPanel() {
  const { workspace } = useWorkspaceStore();
  const [templates, setTemplates] = useState<DocumentTemplateRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [viewLoading, setViewLoading] = useState(false);
  const [viewDetail, setViewDetail] = useState<DocumentTemplateDetail | null>(
    null
  );

  const workspaceId = workspace?.id?.trim() ?? "";

  const reload = useCallback(async () => {
    if (!isApiDataSource()) {
      setTemplates([]);
      return;
    }
    if (!workspaceId) {
      setTemplates([]);
      return;
    }
    setLoading(true);
    try {
      const rows = await listApiDocumentTemplates(workspaceId);
      setTemplates(rows);
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to load document templates"
      );
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const grouped = useMemo(() => {
    const map = new Map<string, DocumentTemplateRow[]>();
    for (const t of templates) {
      const list = map.get(t.category) ?? [];
      list.push(t);
      map.set(t.category, list);
    }
    return Array.from(map.entries());
  }, [templates]);

  const viewSections = useMemo(
    () => (viewDetail ? sectionsFromDetail(viewDetail) : []),
    [viewDetail]
  );
  const viewVersion = viewDetail ? pickViewVersion(viewDetail) : null;

  async function seedSystem() {
    if (!isApiDataSource()) {
      toast.error("Document templates require API mode");
      return;
    }
    if (!workspaceId) {
      toast.error("Workspace is still loading");
      return;
    }
    setBusyId("seed");
    try {
      const result = await seedApiSystemDocumentTemplates(workspaceId);
      toast.success(`System templates ready (${result.seededCount})`);
      await reload();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Seed failed");
    } finally {
      setBusyId(null);
    }
  }

  async function viewTemplate(template: DocumentTemplateRow) {
    if (!workspaceId) return;
    setBusyId(template.id);
    setViewOpen(true);
    setViewLoading(true);
    setViewDetail(null);
    try {
      const detail = await getApiDocumentTemplate(workspaceId, template.id);
      setViewDetail(detail);
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to load template"
      );
      setViewOpen(false);
    } finally {
      setViewLoading(false);
      setBusyId(null);
    }
  }

  async function duplicate(template: DocumentTemplateRow) {
    if (!workspaceId) return;
    setBusyId(template.id);
    try {
      await duplicateApiDocumentTemplate(workspaceId, template.id);
      toast.success(`Duplicated “${template.name}” into this workspace`);
      await reload();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Duplicate failed");
    } finally {
      setBusyId(null);
    }
  }

  async function setDefault(template: DocumentTemplateRow) {
    if (!workspaceId) return;
    if (template.isSystem || !template.workspaceId) {
      toast.message("Duplicate the system template first, then set default");
      return;
    }
    setBusyId(template.id);
    try {
      await patchApiDocumentTemplate(workspaceId, template.id, {
        isDefault: true,
        status: "published",
      });
      toast.success("Default template updated");
      await reload();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <SectionCard
        title="Document templates"
        description="Reusable schemas for BRD, FRD, SRS, handover and other managed docs. Proposal, SOW, NDA and change orders stay linked to their existing sources."
        action={
          <Button
            size="sm"
            variant="outline"
            disabled={busyId === "seed" || loading}
            onClick={() => void seedSystem()}
          >
            Seed system defaults
          </Button>
        }
      >
        {!isApiDataSource() ? (
          <p className="text-sm text-muted-foreground">
            Switch to API mode to manage document templates.
          </p>
        ) : !workspaceId ? (
          <p className="text-sm text-muted-foreground">
            Waiting for workspace…
          </p>
        ) : loading ? (
          <p className="text-sm text-muted-foreground">Loading templates…</p>
        ) : templates.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No templates yet. Seed the 17 system defaults to get started.
          </p>
        ) : (
          <div className="space-y-5">
            {grouped.map(([category, rows]) => (
              <div key={category}>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {CATEGORY_LABELS[category] ?? category}
                </h3>
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {rows.map((t) => (
                    <li
                      key={t.id}
                      className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-medium">{t.name}</span>
                          {t.isSystem ? (
                            <Badge variant="secondary">System</Badge>
                          ) : (
                            <Badge variant="outline">Workspace</Badge>
                          )}
                          {t.isDefault ? <Badge>Default</Badge> : null}
                          <Badge variant="outline">{t.status}</Badge>
                          <Badge variant="outline">{t.ownershipMode}</Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {t.typeCode}
                          {t.description ? ` · ${t.description}` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyId === t.id}
                          onClick={() => void viewTemplate(t)}
                        >
                          View
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyId === t.id}
                          onClick={() => void duplicate(t)}
                        >
                          Duplicate
                        </Button>
                        {!t.isSystem ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busyId === t.id || t.isDefault}
                            onClick={() => void setDefault(t)}
                          >
                            Set default
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <Dialog
        open={viewOpen}
        onOpenChange={(open) => {
          setViewOpen(open);
          if (!open) setViewDetail(null);
        }}
      >
        <DialogContent
          className="max-h-[90vh] overflow-y-auto sm:max-w-xl"
          showCloseButton
        >
          <DialogHeader>
            <DialogTitle>
              {viewDetail?.name ?? "Template preview"}
            </DialogTitle>
            <DialogDescription>
              {viewDetail
                ? `${viewDetail.typeCode}${
                    viewDetail.description ? ` · ${viewDetail.description}` : ""
                  }`
                : "Loading template structure…"}
            </DialogDescription>
          </DialogHeader>

          {viewLoading ? (
            <p className="text-sm text-muted-foreground">Loading sections…</p>
          ) : viewDetail ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5">
                {viewDetail.isSystem ? (
                  <Badge variant="secondary">System</Badge>
                ) : (
                  <Badge variant="outline">Workspace</Badge>
                )}
                <Badge variant="outline">{viewDetail.status}</Badge>
                <Badge variant="outline">{viewDetail.ownershipMode}</Badge>
                {viewVersion ? (
                  <Badge variant="outline">
                    v{viewVersion.versionNumber} · {viewVersion.status}
                  </Badge>
                ) : null}
                <Badge variant="outline">
                  {CATEGORY_LABELS[viewDetail.category] ?? viewDetail.category}
                </Badge>
              </div>

              {viewDetail.ownershipMode === "linked" ? (
                <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                  Linked template — live content is owned by{" "}
                  {viewDetail.linkedSourceKind?.replaceAll("_", " ") ??
                    "another system"}
                  . Sections below show the expected outline only.
                </p>
              ) : null}

              {viewSections.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No sections defined on this template version.
                </p>
              ) : (
                <ol className="space-y-2">
                  {viewSections.map((section, index) => (
                    <li
                      key={section.key || `${index}`}
                      className="rounded-lg border border-border px-3 py-2.5"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs tabular-nums text-muted-foreground">
                          {index + 1}.
                        </span>
                        <span className="text-sm font-medium">
                          {section.title}
                        </span>
                        {section.required ? (
                          <Badge variant="secondary">Required</Badge>
                        ) : (
                          <Badge variant="outline">Optional</Badge>
                        )}
                        {section.fieldType ? (
                          <Badge variant="outline">{section.fieldType}</Badge>
                        ) : null}
                      </div>
                      {section.help ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {section.help}
                        </p>
                      ) : null}
                      <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                        {section.key}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Could not load this template.
            </p>
          )}

          <DialogFooter showCloseButton />
        </DialogContent>
      </Dialog>
    </>
  );
}
