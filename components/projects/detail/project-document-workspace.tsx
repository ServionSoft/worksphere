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
  getApiManagedDocumentAiContext,
  getApiProjectDocumentWorkspace,
  rebuildApiProjectDocumentRegistry,
  type AiDocumentContextPreview,
  type AiDocumentGenerationMeta,
  type DocumentWorkspaceItem,
  type DocumentWorkspaceResponse,
} from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import { useWorkspaceStore } from "@/lib/workspace-store";
import { ProjectDocuments } from "@/components/projects/detail/project-documents";
import { ManagedDocumentStudio } from "@/components/documents/managed-document-studio";
import { cn } from "@/lib/utils";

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
  { value: "service_agreement", label: "Master Services Agreement (MSA)" },
  { value: "dpa", label: "Data Processing Agreement (DPA)" },
  { value: "sla", label: "Service Level Agreement (SLA)" },
  { value: "change_request", label: "Change Request" },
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
};

type WorkspaceView = "library" | "create" | "edit";
type CreateMode = "ai" | "blank";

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

function DocumentsStepHeader({
  view,
  onLibrary,
}: {
  view: WorkspaceView;
  onLibrary: () => void;
}) {
  const steps: Array<{ id: WorkspaceView; label: string }> = [
    { id: "library", label: "Library" },
    { id: "create", label: "Create" },
    { id: "edit", label: "Edit & send" },
  ];
  return (
    <nav
      aria-label="Document steps"
      className="flex flex-wrap items-center gap-1 text-sm"
    >
      {steps.map((step, index) => {
        const active = view === step.id;
        const reached =
          view === "edit" ||
          (view === "create" && step.id !== "edit") ||
          step.id === "library";
        return (
          <div key={step.id} className="flex items-center gap-1">
            {index > 0 ? (
              <span className="px-1 text-muted-foreground" aria-hidden>
                /
              </span>
            ) : null}
            <button
              type="button"
              disabled={step.id === "edit" || (step.id === "create" && view === "library")}
              onClick={() => {
                if (step.id === "library") onLibrary();
              }}
              className={cn(
                "rounded-md px-2 py-1 text-xs font-medium transition-colors",
                active
                  ? "bg-foreground text-background"
                  : reached
                    ? "text-foreground hover:bg-muted"
                    : "text-muted-foreground"
              )}
            >
              {index + 1}. {step.label}
            </button>
          </div>
        );
      })}
    </nav>
  );
}

interface ProjectDocumentWorkspaceProps {
  projectId: string;
}

export function ProjectDocumentWorkspace({
  projectId,
}: ProjectDocumentWorkspaceProps) {
  const { workspace } = useWorkspaceStore();
  const [view, setView] = useState<WorkspaceView>("library");
  const [createMode, setCreateMode] = useState<CreateMode>("ai");
  const [data, setData] = useState<DocumentWorkspaceResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [typeCode, setTypeCode] = useState<string>("brd");
  const [title, setTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [showAiContext, setShowAiContext] = useState(false);

  const [aiType, setAiType] = useState<string>("brd");
  const [aiTitle, setAiTitle] = useState("");
  const [aiInstructions, setAiInstructions] = useState("");
  const [aiPreview, setAiPreview] = useState<AiDocumentContextPreview | null>(
    null
  );
  const [aiMeta, setAiMeta] = useState<AiDocumentGenerationMeta | null>(null);
  const [aiLoadingPreview, setAiLoadingPreview] = useState(false);
  const [aiGenerating, setAiGenerating] = useState(false);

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

  useEffect(() => {
    if (view !== "create" || createMode !== "ai") return;
    let cancelled = false;
    setAiLoadingPreview(true);
    void getApiManagedDocumentAiContext(workspace.id, projectId, aiType)
      .then((preview) => {
        if (!cancelled) setAiPreview(preview);
      })
      .catch(() => {
        if (!cancelled) setAiPreview(null);
      })
      .finally(() => {
        if (!cancelled) setAiLoadingPreview(false);
      });
    return () => {
      cancelled = true;
    };
  }, [view, createMode, workspace.id, projectId, aiType]);

  const missingRequired = useMemo(
    () =>
      (data?.recommendations ?? []).filter(
        (r) => r.level === "required" && !r.present
      ),
    [data]
  );

  function goLibrary() {
    setView("library");
    setActiveDocId(null);
    void reload();
  }

  function goCreate() {
    setView("create");
    setCreateMode("ai");
    setShowAiContext(false);
  }

  function goEdit(documentId: string, meta?: AiDocumentGenerationMeta | null) {
    setActiveDocId(documentId);
    if (meta) setAiMeta(meta);
    setView("edit");
  }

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
      toast.success("Document created");
      setTitle("");
      await reload();
      goEdit(doc.id);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Create failed");
    } finally {
      setCreating(false);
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

  async function runAiGenerate() {
    setAiGenerating(true);
    try {
      const result = await generateApiManagedDocumentAi(workspace.id, projectId, {
        typeCode: aiType,
        title: aiTitle.trim() || undefined,
        additionalInstructions: aiInstructions.trim() || undefined,
      });
      setAiMeta(result.generationMeta);
      setAiPreview(result.preview);
      if (!result.document?.id) {
        throw new Error("AI generation returned no document");
      }
      toast.success("Draft ready — review, export PDF, then send");
      await reload();
      goEdit(result.document.id, result.generationMeta);
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "AI generation failed"
      );
    } finally {
      setAiGenerating(false);
    }
  }

  function openItem(item: DocumentWorkspaceItem) {
    if (item.sourceKind === "managed" && item.managedDocumentId) {
      goEdit(item.managedDocumentId);
      return;
    }
    window.location.href = item.href;
  }

  if (!isApiDataSource()) {
    return <ProjectDocuments projectId={projectId} />;
  }

  if (view === "edit" && activeDocId) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <DocumentsStepHeader view={view} onLibrary={goLibrary} />
          <Button size="sm" variant="outline" onClick={goLibrary}>
            Back to library
          </Button>
        </div>
        <ManagedDocumentStudio
          workspaceId={workspace.id}
          documentId={activeDocId}
          generationMeta={aiMeta}
          onClose={goLibrary}
        />
      </div>
    );
  }

  if (view === "create") {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <DocumentsStepHeader view={view} onLibrary={goLibrary} />
          <Button size="sm" variant="ghost" onClick={goLibrary}>
            Back to library
          </Button>
        </div>

        <SectionCard
          title="Create document"
          description="Generate with AI or start from a blank template. Drafts stay internal until you send them."
        >
          <div className="mb-4 flex flex-wrap gap-1.5">
            <Button
              size="sm"
              variant={createMode === "ai" ? "default" : "outline"}
              onClick={() => {
                setCreateMode("ai");
                if (!aiPreview) void loadAiPreview();
              }}
            >
              Generate with AI
            </Button>
            <Button
              size="sm"
              variant={createMode === "blank" ? "default" : "outline"}
              onClick={() => setCreateMode("blank")}
            >
              Blank document
            </Button>
          </div>

          <p className="mb-3 text-xs text-muted-foreground">
            Proposal, SOW, NDA, and Change Order use their own workflows:{" "}
            {Object.entries(LINKED_REDIRECTS).map(([code, info], i) => (
              <span key={code}>
                {i > 0 ? " · " : null}
                <Link
                  href={info.href(projectId)}
                  className="underline underline-offset-2"
                  title={info.message}
                >
                  {info.label}
                </Link>
              </span>
            ))}
          </p>

          {createMode === "ai" ? (
            <div className="space-y-3">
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

              <Textarea
                placeholder="Optional instructions for this draft"
                value={aiInstructions}
                rows={3}
                onChange={(e) => setAiInstructions(e.target.value)}
              />

              <div>
                <button
                  type="button"
                  className="text-xs font-medium text-muted-foreground underline-offset-2 hover:underline"
                  onClick={() => {
                    setShowAiContext((v) => !v);
                    if (!aiPreview) void loadAiPreview();
                  }}
                >
                  {showAiContext ? "Hide project context" : "Show project context"}
                </button>
                {showAiContext ? (
                  <div className="mt-2 space-y-2 rounded-lg border border-border bg-muted/20 p-3 text-sm">
                    {aiLoadingPreview ? (
                      <p className="text-muted-foreground">Loading context…</p>
                    ) : aiPreview ? (
                      <>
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
                          {aiPreview.summary.projectName}
                          {aiPreview.summary.clientName
                            ? ` · ${aiPreview.summary.clientName}`
                            : ""}
                        </p>
                        {aiPreview.missingInformation.length > 0 ? (
                          <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-amber-950 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-100">
                            <p className="mb-1 text-xs font-semibold uppercase tracking-wide">
                              Missing from project
                            </p>
                            <ul className="list-disc space-y-0.5 pl-4 text-sm">
                              {aiPreview.missingInformation.map((item) => (
                                <li key={item}>{item}</li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={aiGenerating}
                          onClick={() => void loadAiPreview()}
                        >
                          Refresh context
                        </Button>
                      </>
                    ) : (
                      <p className="text-muted-foreground">No context loaded.</p>
                    )}
                  </div>
                ) : null}
              </div>

              <Button
                disabled={aiGenerating || aiLoadingPreview}
                onClick={() => void runAiGenerate()}
              >
                {aiGenerating ? "Generating…" : "Generate draft"}
              </Button>
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-[1fr_1.4fr_auto]">
              <Select value={typeCode} onValueChange={(v) => v && setTypeCode(v)}>
                <SelectTrigger>
                  <SelectValue />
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
                placeholder="Document title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <Button disabled={creating} onClick={() => void createManaged()}>
                {creating ? "Creating…" : "Create"}
              </Button>
            </div>
          )}
        </SectionCard>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <DocumentsStepHeader view={view} onLibrary={goLibrary} />
      </div>

      <SectionCard
        title="Project documents"
        description="Open a managed document to edit and send, or create a new one."
        action={
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" onClick={goCreate}>
              New document
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void rebuild()}>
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
            Missing recommended docs:{" "}
            {missingRequired.map((r) => r.name).join(", ")}
          </div>
        ) : null}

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
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {item.typeCode}
                          {item.versionLabel ? ` · ${item.versionLabel}` : ""}
                        </p>
                      </div>
                      <div className="flex gap-1.5">
                        {item.sourceKind === "managed" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openItem(item)}
                          >
                            Open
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

      <ProjectDocuments projectId={projectId} />
    </div>
  );
}
