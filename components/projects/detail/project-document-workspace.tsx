"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api/client";
import {
  createApiManagedDocument,
  generateApiManagedDocumentAi,
  getApiManagedDocument,
  getApiManagedDocumentAiContext,
  getApiProjectDocumentWorkspace,
  rebuildApiProjectDocumentRegistry,
  regenerateApiManagedDocumentSections,
  saveApiManagedDocumentVersion,
  type AiDocumentContextPreview,
  type AiDocumentGenerationMeta,
  type DocumentWorkspaceItem,
  type DocumentWorkspaceResponse,
  type ManagedDocumentRow,
} from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import { useWorkspaceStore } from "@/lib/workspace-store";
import { ProjectDocuments } from "@/components/projects/detail/project-documents";

const AI_TYPES = [
  { value: "discovery_questionnaire", label: "Discovery Questionnaire" },
  { value: "brd", label: "Business Requirements (BRD)" },
  { value: "frd", label: "Functional Requirements (FRD)" },
  { value: "srs", label: "Software Requirements (SRS)" },
  { value: "tech_design", label: "Technical Design" },
  { value: "api_spec", label: "API Specification" },
  { value: "test_plan", label: "Test Plan" },
  { value: "uat", label: "UAT Document" },
  { value: "client_acceptance", label: "Client Acceptance" },
  { value: "handover", label: "Handover Document" },
  { value: "service_agreement", label: "Service Agreement (draft)" },
  { value: "maintenance_agreement", label: "Maintenance Agreement" },
] as const;

const LINKED_REDIRECTS: Record<
  string,
  { label: string; href: (projectId: string) => string; message: string }
> = {
  proposal: {
    label: "Proposal",
    href: (id) => `/projects/${id}?tab=proposal`,
    message: "Use Proposal Studio — not managed AI generation.",
  },
  sow: {
    label: "SOW",
    href: (id) => `/projects/${id}?tab=proposal`,
    message: "Contractual SOW stays on the scope/baseline system.",
  },
  nda: {
    label: "NDA",
    href: (id) => `/projects/${id}?tab=documents`,
    message: "NDA uses the legal document workflow.",
  },
  change_order: {
    label: "Change Order",
    href: (id) => `/projects/${id}?tab=change-orders`,
    message: "Open the change-order workflow.",
  },
  change_request: {
    label: "Change Request",
    href: (id) => `/projects/${id}?tab=change-orders`,
    message: "Change requests use the change-order workflow.",
  },
};

const MANUAL_CREATE_TYPES = [
  ...AI_TYPES,
  { value: "change_request", label: "Change Request (manual draft)" },
] as const;

type SectionDraft = {
  body: string;
  adminEdited: boolean;
  source: "ai" | "admin" | "manual";
};

function sourceBadge(kind: string) {
  switch (kind) {
    case "managed":
      return "Managed";
    case "scope_version":
      return "Proposal / scope";
    case "contract_baseline":
      return "Baseline";
    case "legal_document":
      return "Legal / NDA";
    case "change_order":
      return "Change order";
    case "file":
      return "File";
    default:
      return kind;
  }
}

function MetaPanel({
  title,
  items,
  tone,
}: {
  title: string;
  items: string[];
  tone: "amber" | "slate" | "rose" | "sky";
}) {
  if (!items.length) return null;
  const tones = {
    amber:
      "border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-100",
    slate:
      "border-border bg-muted/40 text-foreground",
    rose: "border-rose-200 bg-rose-50 text-rose-950 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-100",
    sky: "border-sky-200 bg-sky-50 text-sky-950 dark:border-sky-900/40 dark:bg-sky-950/30 dark:text-sky-100",
  };
  return (
    <div className={`rounded-lg border px-3 py-2 text-sm ${tones[tone]}`}>
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide opacity-80">
        {title}
      </p>
      <ul className="list-disc space-y-0.5 pl-4">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

interface ProjectDocumentWorkspaceProps {
  projectId: string;
}

export function ProjectDocumentWorkspace({
  projectId,
}: ProjectDocumentWorkspaceProps) {
  const { workspace } = useWorkspaceStore();
  const [data, setData] = useState<DocumentWorkspaceResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [typeCode, setTypeCode] = useState<string>("brd");
  const [title, setTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [activeDoc, setActiveDoc] = useState<ManagedDocumentRow | null>(null);
  const [draftSections, setDraftSections] = useState<Record<string, SectionDraft>>(
    {}
  );
  const [saving, setSaving] = useState(false);

  const [aiOpen, setAiOpen] = useState(false);
  const [aiType, setAiType] = useState<string>("brd");
  const [aiTitle, setAiTitle] = useState("");
  const [aiInstructions, setAiInstructions] = useState("");
  const [aiPreview, setAiPreview] = useState<AiDocumentContextPreview | null>(
    null
  );
  const [aiMeta, setAiMeta] = useState<AiDocumentGenerationMeta | null>(null);
  const [aiLoadingPreview, setAiLoadingPreview] = useState(false);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [regenKey, setRegenKey] = useState<string | null>(null);
  const [regenInstructions, setRegenInstructions] = useState("");
  const [regenBusy, setRegenBusy] = useState(false);

  const reload = useCallback(async () => {
    if (!isApiDataSource()) {
      setData(null);
      return;
    }
    setLoading(true);
    try {
      const ws = await getApiProjectDocumentWorkspace(workspace.id, projectId);
      setData(ws);
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to load document workspace"
      );
    } finally {
      setLoading(false);
    }
  }, [workspace.id, projectId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const missingRequired = useMemo(
    () =>
      (data?.recommendations ?? []).filter(
        (r) => r.level === "required" && !r.present
      ),
    [data]
  );

  async function rebuild() {
    try {
      const ws = await rebuildApiProjectDocumentRegistry(workspace.id, projectId);
      setData(ws);
      toast.success("Registry rebuilt from linked sources");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Rebuild failed");
    }
  }

  async function createManaged() {
    if (!title.trim()) {
      toast.error("Title is required");
      return;
    }
    if (LINKED_REDIRECTS[typeCode]) {
      toast.message(LINKED_REDIRECTS[typeCode].message);
      window.location.href = LINKED_REDIRECTS[typeCode].href(projectId);
      return;
    }
    setCreating(true);
    try {
      const doc = await createApiManagedDocument(workspace.id, projectId, {
        typeCode,
        title: title.trim(),
      });
      toast.success("Managed document created");
      setTitle("");
      await reload();
      await openManaged(doc.id);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Create failed");
    } finally {
      setCreating(false);
    }
  }

  function applyDocToEditor(
    doc: ManagedDocumentRow,
    meta?: AiDocumentGenerationMeta | null
  ) {
    setActiveDoc(doc);
    const content = (doc.currentVersion?.contentJson ?? {}) as Record<
      string,
      {
        body?: string;
        adminEdited?: boolean;
        source?: string;
      }
    >;
    const adminSet = new Set(doc.currentVersion?.adminEditedSections ?? []);
    const next: Record<string, SectionDraft> = {};
    for (const [key, val] of Object.entries(content)) {
      const adminEdited = Boolean(val?.adminEdited) || adminSet.has(key);
      next[key] = {
        body: typeof val?.body === "string" ? val.body : "",
        adminEdited,
        source: adminEdited
          ? "admin"
          : val?.source === "ai"
            ? "ai"
            : "manual",
      };
    }
    setDraftSections(next);
    if (meta) setAiMeta(meta);
    else if (doc.currentVersion?.aiAssumptions?.length) {
      setAiMeta({
        usedContext: [],
        missingInformation: [],
        assumptions: doc.currentVersion.aiAssumptions,
        contradictions: [],
        warnings: [],
      });
    }
  }

  async function openManaged(id: string) {
    try {
      const doc = await getApiManagedDocument(workspace.id, id);
      applyDocToEditor(doc);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Open failed");
    }
  }

  async function saveContent() {
    if (!activeDoc?.id) return;
    setSaving(true);
    try {
      const contentJson: Record<
        string,
        {
          body: string;
          tables: unknown[];
          adminEdited: boolean;
          source: string;
        }
      > = {};
      const adminEditedSections: string[] = [];
      for (const [key, section] of Object.entries(draftSections)) {
        contentJson[key] = {
          body: section.body,
          tables: [],
          adminEdited: section.adminEdited,
          source: section.adminEdited ? "admin" : section.source,
        };
        if (section.adminEdited) adminEditedSections.push(key);
      }
      await saveApiManagedDocumentVersion(workspace.id, activeDoc.id, {
        contentJson,
        adminEditedSections,
      });
      toast.success("Draft saved");
      await openManaged(activeDoc.id);
      await reload();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function loadAiPreview(nextType = aiType) {
    setAiLoadingPreview(true);
    try {
      const preview = await getApiManagedDocumentAiContext(
        workspace.id,
        projectId,
        nextType
      );
      setAiPreview(preview);
    } catch (err) {
      setAiPreview(null);
      toast.error(
        err instanceof ApiError ? err.message : "Failed to load AI context"
      );
    } finally {
      setAiLoadingPreview(false);
    }
  }

  async function runAiGenerate(opts?: { replaceAdminEdited?: boolean }) {
    setAiGenerating(true);
    try {
      const result = await generateApiManagedDocumentAi(workspace.id, projectId, {
        typeCode: aiType,
        title: aiTitle.trim() || undefined,
        additionalInstructions: aiInstructions.trim() || undefined,
        documentId: activeDoc?.typeCode === aiType ? activeDoc.id : undefined,
        replaceAdminEdited: opts?.replaceAdminEdited,
      });
      setAiMeta(result.generationMeta);
      setAiPreview(result.preview);
      if (result.document) {
        applyDocToEditor(result.document, result.generationMeta);
      }
      toast.success("AI draft generated — review before send/approve");
      await reload();
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "AI generation failed"
      );
    } finally {
      setAiGenerating(false);
    }
  }

  async function confirmFullRegenerate() {
    const hasAdminEdits = Object.values(draftSections).some((s) => s.adminEdited);
    if (hasAdminEdits) {
      const ok = window.confirm(
        "Some sections were edited by an admin. Full regeneration will keep those sections unless you confirm replacement.\n\nClick OK to regenerate and REPLACE admin-edited sections, or Cancel to keep them."
      );
      await runAiGenerate({ replaceAdminEdited: ok });
      return;
    }
    await runAiGenerate({ replaceAdminEdited: false });
  }

  async function regenerateSection(sectionKey: string) {
    if (!activeDoc?.currentVersion?.id) {
      toast.error("Open a draft document first");
      return;
    }
    const isAdmin = draftSections[sectionKey]?.adminEdited;
    let replaceAdminEdited = false;
    if (isAdmin) {
      const ok = window.confirm(
        `Section "${sectionKey}" was admin-edited. Replace it with a new AI draft?`
      );
      if (!ok) return;
      replaceAdminEdited = true;
    }
    setRegenBusy(true);
    try {
      const result = await regenerateApiManagedDocumentSections(
        workspace.id,
        activeDoc.id,
        activeDoc.currentVersion.id,
        {
          sectionKeys: [sectionKey],
          additionalInstructions: regenInstructions.trim() || undefined,
          replaceAdminEdited,
        }
      );
      setAiMeta(result.generationMeta);
      if (result.document) {
        applyDocToEditor(result.document, result.generationMeta);
      }
      setRegenKey(null);
      setRegenInstructions("");
      toast.success(`Section "${sectionKey}" regenerated`);
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Section regeneration failed"
      );
    } finally {
      setRegenBusy(false);
    }
  }

  function openItem(item: DocumentWorkspaceItem) {
    if (item.sourceKind === "managed" && item.managedDocumentId) {
      void openManaged(item.managedDocumentId);
      return;
    }
    window.location.href = item.href;
  }

  if (!isApiDataSource()) {
    return <ProjectDocuments projectId={projectId} />;
  }

  return (
    <div className="space-y-4">
      <SectionCard
        title="Project documents"
        description="Federated workspace: managed docs plus linked proposals, baselines, NDAs, change orders and files. Linked rows open their source of truth — they are not copied here."
        action={
          <div className="flex flex-wrap gap-1.5">
            <Button
              size="sm"
              variant={aiOpen ? "secondary" : "default"}
              onClick={() => {
                setAiOpen((v) => !v);
                if (!aiPreview) void loadAiPreview();
              }}
            >
              Generate with AI
            </Button>
            <Button size="sm" variant="outline" onClick={() => void rebuild()}>
              Rebuild index
            </Button>
          </div>
        }
      >
        {loading && !data ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : null}

        {missingRequired.length > 0 ? (
          <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-100">
            Missing required for complex projects:{" "}
            {missingRequired.map((r) => r.name).join(", ")}
          </div>
        ) : null}

        {aiOpen ? (
          <div className="mb-4 space-y-3 rounded-lg border border-border bg-muted/20 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">AI document generation</h3>
              <p className="text-xs text-muted-foreground">
                Draft only — never auto-sends, approves, or signs.
              </p>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <Select
                value={aiType}
                onValueChange={(v) => {
                  if (!v) return;
                  setAiType(v);
                  void loadAiPreview(v);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Document type" />
                </SelectTrigger>
                <SelectContent>
                  {AI_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                placeholder="Optional title"
                value={aiTitle}
                onChange={(e) => setAiTitle(e.target.value)}
              />
            </div>

            <div className="rounded-md border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
              Linked systems (open instead of AI managed generate):{" "}
              {Object.entries(LINKED_REDIRECTS).map(([code, info]) => (
                <Link
                  key={code}
                  href={info.href(projectId)}
                  className="mr-2 underline"
                  title={info.message}
                >
                  {info.label}
                </Link>
              ))}
            </div>

            <Textarea
              placeholder="Optional additional instructions / context for this draft"
              value={aiInstructions}
              rows={3}
              onChange={(e) => setAiInstructions(e.target.value)}
            />

            {aiLoadingPreview ? (
              <p className="text-sm text-muted-foreground">
                Loading project context…
              </p>
            ) : aiPreview ? (
              <div className="space-y-2 text-sm">
                <p>
                  Template:{" "}
                  <span className="font-medium">
                    {aiPreview.template.name ?? "System default"}
                    {aiPreview.template.versionNumber
                      ? ` (v${aiPreview.template.versionNumber})`
                      : ""}
                  </span>
                </p>
                <p className="text-muted-foreground">
                  Context: {aiPreview.summary.projectName}
                  {aiPreview.summary.clientName
                    ? ` · ${aiPreview.summary.clientName}`
                    : ""}
                  {aiPreview.summary.industry
                    ? ` · ${aiPreview.summary.industry}`
                    : ""}{" "}
                  · approved scope{" "}
                  {aiPreview.summary.hasApprovedScope ? "yes" : "no"} · baseline{" "}
                  {aiPreview.summary.hasApprovedBaseline ? "yes" : "no"} ·
                  milestones {aiPreview.summary.approvedMilestoneCount} · change
                  orders {aiPreview.summary.changeOrderCount}
                </p>
                <p className="text-xs text-muted-foreground">
                  Keys: {aiPreview.usedContextKeys.join(", ")}
                </p>
                <MetaPanel
                  title="Missing information (from project)"
                  items={aiPreview.missingInformation}
                  tone="amber"
                />
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={aiGenerating || aiLoadingPreview}
                onClick={() => void runAiGenerate()}
              >
                {aiGenerating ? "Generating…" : "Generate draft"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={aiGenerating}
                onClick={() => void loadAiPreview()}
              >
                Refresh context
              </Button>
              {activeDoc?.typeCode === aiType ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={aiGenerating}
                  onClick={() => void confirmFullRegenerate()}
                >
                  Regenerate full draft
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}

        <div className="mb-4 grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-[1fr_1.4fr_auto]">
          <Select value={typeCode} onValueChange={(v) => v && setTypeCode(v)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MANUAL_CREATE_TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            placeholder="Document title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Button
            size="sm"
            disabled={creating}
            onClick={() => void createManaged()}
          >
            Create managed
          </Button>
        </div>

        <div className="space-y-4">
          {(data?.grouped ?? []).map((group) => (
            <div key={group.stage}>
              <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {group.label}
              </h3>
              {group.items.length === 0 ? (
                <p className="text-sm text-muted-foreground">No documents yet</p>
              ) : (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {group.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            className="text-left text-sm font-medium hover:underline"
                            onClick={() => openItem(item)}
                          >
                            {item.title}
                          </button>
                          <Badge variant="outline">
                            {sourceBadge(item.sourceKind)}
                          </Badge>
                          <Badge variant="secondary">{item.status}</Badge>
                          {item.versionLabel ? (
                            <Badge variant="outline">{item.versionLabel}</Badge>
                          ) : null}
                          <Badge variant="outline">{item.visibility}</Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {item.typeCode}
                        </p>
                      </div>
                      <div className="flex gap-1.5">
                        {item.sourceKind === "managed" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openItem(item)}
                          >
                            Edit
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            render={<Link href={item.href} />}
                            nativeButton={false}
                          >
                            Open source
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </SectionCard>

      {activeDoc ? (
        <SectionCard
          title={`${activeDoc.title} (${activeDoc.referenceCode || activeDoc.typeCode})`}
          description="Structured draft editor. AI sections and admin edits are labeled. TipTap rich editing is Phase 4."
          action={
            <div className="flex gap-1.5">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setActiveDoc(null);
                  setDraftSections({});
                }}
              >
                Close
              </Button>
              <Button
                size="sm"
                disabled={saving}
                onClick={() => void saveContent()}
              >
                Save draft
              </Button>
            </div>
          }
        >
          <p className="mb-3 text-xs text-muted-foreground">
            Status: {activeDoc.status} · Visibility: {activeDoc.visibility} ·
            Version: v{activeDoc.currentVersion?.versionNumber ?? "—"} · Source:{" "}
            {activeDoc.currentVersion?.source ?? "manual"}
          </p>

          {aiMeta ? (
            <div className="mb-4 space-y-2">
              <MetaPanel
                title="Missing information"
                items={aiMeta.missingInformation}
                tone="amber"
              />
              <MetaPanel
                title="Assumptions"
                items={aiMeta.assumptions}
                tone="sky"
              />
              <MetaPanel
                title="Contradictions"
                items={aiMeta.contradictions}
                tone="rose"
              />
              <MetaPanel
                title="Warnings"
                items={aiMeta.warnings}
                tone="amber"
              />
              {aiMeta.preservedAdminSections?.length ? (
                <MetaPanel
                  title="Preserved admin-edited sections"
                  items={aiMeta.preservedAdminSections}
                  tone="slate"
                />
              ) : null}
            </div>
          ) : null}

          {activeDoc.versions && activeDoc.versions.length > 0 ? (
            <div className="mb-4 rounded-lg border border-border px-3 py-2">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Version history
              </p>
              <ul className="space-y-1 text-xs text-muted-foreground">
                {activeDoc.versions.map((v) => (
                  <li key={v.id}>
                    v{v.versionNumber} · {v.status} · {v.source} ·{" "}
                    {new Date(v.createdAt).toLocaleString()}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="space-y-3">
            {Object.keys(draftSections).length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No sections yet. Generate with AI or create from a template.
              </p>
            ) : (
              Object.entries(draftSections).map(([key, section]) => (
                <div
                  key={key}
                  className="space-y-1 rounded-lg border border-border p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {key.replace(/_/g, " ")}
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={section.adminEdited ? "secondary" : "outline"}
                      >
                        {section.adminEdited
                          ? "Admin edited"
                          : section.source === "ai"
                            ? "AI generated"
                            : "Manual"}
                      </Badge>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={regenBusy}
                        onClick={() =>
                          setRegenKey((prev) => (prev === key ? null : key))
                        }
                      >
                        Regenerate section
                      </Button>
                    </div>
                  </div>
                  <Textarea
                    value={section.body}
                    rows={5}
                    onChange={(e) =>
                      setDraftSections((prev) => ({
                        ...prev,
                        [key]: {
                          body: e.target.value,
                          adminEdited: true,
                          source: "admin",
                        },
                      }))
                    }
                  />
                  {regenKey === key ? (
                    <div className="space-y-2 rounded-md border border-dashed border-border p-2">
                      <Textarea
                        placeholder="Optional instructions for this section only"
                        rows={2}
                        value={regenInstructions}
                        onChange={(e) => setRegenInstructions(e.target.value)}
                      />
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          disabled={regenBusy}
                          onClick={() => void regenerateSection(key)}
                        >
                          {regenBusy ? "Regenerating…" : "Apply regeneration"}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setRegenKey(null);
                            setRegenInstructions("");
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </SectionCard>
      ) : null}

      <ProjectDocuments projectId={projectId} />
    </div>
  );
}
