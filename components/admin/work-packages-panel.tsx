"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Package } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  acceptApiQuotation,
  createApiWorkPackage,
  fetchApiWorkPackagePublishPreview,
  fetchApiWorkPackages,
  listApiProjectSprints,
  transitionApiWorkPackage,
} from "@/lib/api/workspace-api";
import { formatCurrency, formatShortDate } from "@/lib/format";
import { isApiDataSource } from "@/lib/data-source";
import type { Sprint } from "@/lib/api/workspace-api";
import type { MarketplaceWorkPackage } from "@/lib/work-package-types";
import { useWorkspaceStore } from "@/lib/workspace-store";

const STATUS_GROUPS: Array<{ key: string; label: string; statuses: string[] }> =
  [
    { key: "draft", label: "Drafts", statuses: ["draft"] },
    {
      key: "review",
      label: "Awaiting review",
      statuses: ["ready_for_review"],
    },
    { key: "published", label: "Published", statuses: ["published"] },
    {
      key: "award",
      label: "Awarded / pending acceptance",
      statuses: ["awarded", "awaiting_acceptance"],
    },
    { key: "active", label: "Active external work", statuses: ["active"] },
    { key: "submitted", label: "Submitted", statuses: ["submitted"] },
    { key: "completed", label: "Completed", statuses: ["completed"] },
    {
      key: "closed",
      label: "Cancelled / declined / expired",
      statuses: ["cancelled", "closed", "declined", "expired", "released"],
    },
  ];

export function WorkPackagesPanel({
  projectIdFilter,
}: {
  projectIdFilter?: string;
}) {
  const { workspace, projects, milestones, tasks, quotations } =
    useWorkspaceStore();
  const workspaceId = workspace?.id;
  const [packages, setPackages] = useState<MarketplaceWorkPackage[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [loading, setLoading] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [previewPkg, setPreviewPkg] = useState<MarketplaceWorkPackage | null>(
    null
  );
  const [previewConflicts, setPreviewConflicts] = useState<
    Array<{ taskId: string; assigneeName?: string }>
  >([]);
  const [releaseConfirm, setReleaseConfirm] = useState(false);

  const [form, setForm] = useState({
    projectId: projectIdFilter ?? "",
    milestoneId: "",
    sprintId: "",
    packageType: "sprint_tasks" as
      | "sprint"
      | "sprint_tasks"
      | "milestone_tasks",
    title: "",
    description: "",
    acceptanceCriteria: "",
    skills: "",
    developerBudget: "1500",
    estimatedDays: "10",
    deadline: "",
    taskIds: [] as string[],
  });

  const reload = useCallback(async () => {
    if (!workspaceId || !isApiDataSource()) return;
    setLoading(true);
    try {
      const rows = await fetchApiWorkPackages(workspaceId, {
        projectId: projectIdFilter,
      });
      setPackages(rows);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load packages");
    } finally {
      setLoading(false);
    }
  }, [workspaceId, projectIdFilter]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (!workspaceId || !form.projectId || !isApiDataSource()) {
      setSprints([]);
      return;
    }
    void listApiProjectSprints(workspaceId, form.projectId)
      .then(setSprints)
      .catch(() => setSprints([]));
  }, [workspaceId, form.projectId]);

  const projectMilestones = useMemo(
    () =>
      milestones.filter(
        (m) => !form.projectId || m.projectId === form.projectId
      ),
    [milestones, form.projectId]
  );

  const projectSprints = useMemo(
    () =>
      (sprints ?? []).filter(
        (s) =>
          (!form.projectId || s.projectId === form.projectId) &&
          (!form.milestoneId || s.milestoneId === form.milestoneId)
      ),
    [sprints, form.projectId, form.milestoneId]
  );

  const selectableTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (form.projectId && t.projectId !== form.projectId) return false;
      if (form.milestoneId && t.milestoneId !== form.milestoneId) return false;
      if (t.parentId) return false;
      if (["done", "cancelled"].includes(t.status)) return false;
      if (form.packageType === "milestone_tasks") return true;
      if (form.sprintId && t.sprintId !== form.sprintId) return false;
      return Boolean(form.sprintId);
    });
  }, [tasks, form]);

  async function createDraft() {
    if (!workspaceId) return;
    if (!form.projectId || !form.milestoneId || !form.title.trim()) {
      toast.error("Project, milestone and title are required");
      return;
    }
    if (form.packageType !== "milestone_tasks" && !form.sprintId) {
      toast.error("Sprint is required for sprint packages");
      return;
    }
    let taskIds = form.taskIds;
    if (form.packageType === "sprint") {
      taskIds = selectableTasks.map((t) => t.id);
    }
    if (!taskIds.length) {
      toast.error("Select at least one task");
      return;
    }
    setBusy("create");
    try {
      await createApiWorkPackage(workspaceId, {
        projectId: form.projectId,
        milestoneId: form.milestoneId,
        sprintId:
          form.packageType === "milestone_tasks" ? null : form.sprintId,
        packageType: form.packageType,
        title: form.title.trim(),
        description: form.description,
        acceptanceCriteria: form.acceptanceCriteria,
        requiredSkills: form.skills
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        developerBudget: Number(form.developerBudget) || 0,
        estimatedDays: Number(form.estimatedDays) || undefined,
        deadline: form.deadline || null,
        taskIds,
      });
      toast.success("Work package draft created");
      setCreateOpen(false);
      await reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Create failed");
    } finally {
      setBusy(null);
    }
  }

  async function runTransition(
    pkg: MarketplaceWorkPackage,
    action:
      | "submit_for_review"
      | "publish"
      | "close"
      | "cancel"
      | "complete"
      | "release_internal",
    extra?: { releaseInternalAssignments?: boolean; reason?: string }
  ) {
    if (!workspaceId) return;
    setBusy(`${pkg.id}:${action}`);
    try {
      await transitionApiWorkPackage(workspaceId, pkg.id, {
        action,
        ...extra,
      });
      toast.success(`Package ${action.replaceAll("_", " ")}`);
      setPreviewPkg(null);
      await reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Transition failed");
    } finally {
      setBusy(null);
    }
  }

  async function openPublishPreview(pkg: MarketplaceWorkPackage) {
    if (!workspaceId) return;
    setBusy(`${pkg.id}:preview`);
    try {
      const preview = await fetchApiWorkPackagePublishPreview(
        workspaceId,
        pkg.id
      );
      setPreviewPkg(pkg);
      setPreviewConflicts(preview.internalAssignmentConflicts ?? []);
      setReleaseConfirm(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Preview failed");
    } finally {
      setBusy(null);
    }
  }

  const bidsFor = (opportunityId: string | null) =>
    opportunityId
      ? quotations.filter((q) => q.opportunityId === opportunityId)
      : [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold tracking-tight">Work packages</h3>
          <p className="text-xs text-muted-foreground">
            Outsource sprint or task subsets via the existing marketplace bid
            flow. Developer budget only — never client price.
          </p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Package className="mr-1.5 h-3.5 w-3.5" />
          New package
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading packages…
        </div>
      ) : null}

      {STATUS_GROUPS.map((group) => {
        const rows = packages.filter((p) => group.statuses.includes(p.status));
        if (!rows.length) return null;
        return (
          <SectionCard key={group.key} title={group.label}>
            <div className="flex flex-col gap-3">
              {rows.map((pkg) => {
                const project = projects.find((p) => p.id === pkg.projectId);
                const bids = bidsFor(pkg.opportunityId);
                return (
                  <div
                    key={pkg.id}
                    className="flex flex-col gap-2 border-b border-border/60 pb-3 last:border-0 last:pb-0"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{pkg.title}</span>
                          <Badge variant="secondary">{pkg.status}</Badge>
                          <Badge variant="outline">v{pkg.packageVersion}</Badge>
                          <Badge variant="outline">{pkg.packageType}</Badge>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {project?.name ?? "Project"} ·{" "}
                          {pkg.taskIds.length} tasks · Budget{" "}
                          {formatCurrency(pkg.developerBudget, pkg.currency)}
                          {pkg.deadline
                            ? ` · Due ${formatShortDate(pkg.deadline)}`
                            : ""}
                          {bids.length ? ` · ${bids.length} bid(s)` : ""}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {pkg.status === "draft" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy !== null}
                            onClick={() =>
                              void runTransition(pkg, "submit_for_review")
                            }
                          >
                            Submit for review
                          </Button>
                        ) : null}
                        {["draft", "ready_for_review"].includes(pkg.status) ? (
                          <Button
                            size="sm"
                            disabled={busy !== null}
                            onClick={() => void openPublishPreview(pkg)}
                          >
                            Publish…
                          </Button>
                        ) : null}
                        {pkg.status === "published" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy !== null}
                            onClick={() => void runTransition(pkg, "close")}
                          >
                            Close
                          </Button>
                        ) : null}
                        {["active", "submitted"].includes(pkg.status) ? (
                          <Button
                            size="sm"
                            disabled={busy !== null}
                            onClick={() => void runTransition(pkg, "complete")}
                          >
                            Mark completed
                          </Button>
                        ) : null}
                        {!["completed", "cancelled", "released"].includes(
                          pkg.status
                        ) ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy !== null}
                            onClick={() =>
                              void runTransition(pkg, "cancel", {
                                reason: "Cancelled by admin",
                              })
                            }
                          >
                            Cancel
                          </Button>
                        ) : null}
                        {["completed", "cancelled", "declined"].includes(
                          pkg.status
                        ) ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy !== null}
                            onClick={() =>
                              void runTransition(pkg, "release_internal")
                            }
                          >
                            Release to internal
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    {pkg.status === "published" && bids.length > 0 ? (
                      <div className="rounded-md bg-muted/40 p-2 text-xs">
                        <div className="mb-1 font-medium">Bids</div>
                        <div className="flex flex-col gap-1">
                          {bids.map((q) => (
                            <div
                              key={q.id}
                              className="flex flex-wrap items-center justify-between gap-2"
                            >
                              <span>
                                {q.developerName} ·{" "}
                                {formatCurrency(q.price, pkg.currency)} ·{" "}
                                {q.estimatedDays}d · {q.status}
                              </span>
                              {["pending", "shortlisted"].includes(q.status) ? (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  disabled={busy !== null}
                                  onClick={async () => {
                                    if (!workspaceId) return;
                                    setBusy(`award:${q.id}`);
                                    try {
                                      await acceptApiQuotation(
                                        workspaceId,
                                        q.id
                                      );
                                      toast.success("Awarded — awaiting acceptance");
                                      await reload();
                                    } catch (e) {
                                      toast.error(
                                        e instanceof Error
                                          ? e.message
                                          : "Award failed"
                                      );
                                    } finally {
                                      setBusy(null);
                                    }
                                  }}
                                >
                                  Award
                                </Button>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </SectionCard>
        );
      })}

      {!loading && packages.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No work packages yet. Create one from a sprint or selected tasks.
        </p>
      ) : null}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create work package</DialogTitle>
            <DialogDescription>
              Package selected production work for the developer marketplace.
              Client pricing is never included.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <Select
              value={form.projectId}
              onValueChange={(v) =>
                setForm((f) => ({
                  ...f,
                  projectId: v ?? "",
                  milestoneId: "",
                  sprintId: "",
                  taskIds: [],
                }))
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="Project" />
              </SelectTrigger>
              <SelectContent>
                {projects.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={form.milestoneId}
              onValueChange={(v) =>
                setForm((f) => ({
                  ...f,
                  milestoneId: v ?? "",
                  sprintId: "",
                  taskIds: [],
                }))
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="Milestone" />
              </SelectTrigger>
              <SelectContent>
                {projectMilestones.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={form.packageType}
              onValueChange={(v) =>
                setForm((f) => ({
                  ...f,
                  packageType: (v ?? "sprint_tasks") as typeof form.packageType,
                  taskIds: [],
                }))
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="sprint">Complete sprint</SelectItem>
                <SelectItem value="sprint_tasks">
                  Selected tasks in a sprint
                </SelectItem>
                <SelectItem value="milestone_tasks">
                  Selected tasks under milestone
                </SelectItem>
              </SelectContent>
            </Select>
            {form.packageType !== "milestone_tasks" ? (
              <Select
                value={form.sprintId}
                onValueChange={(v) =>
                  setForm((f) => ({ ...f, sprintId: v ?? "", taskIds: [] }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Sprint" />
                </SelectTrigger>
                <SelectContent>
                  {projectSprints.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
            <Input
              placeholder="Title"
              value={form.title}
              onChange={(e) =>
                setForm((f) => ({ ...f, title: e.target.value }))
              }
            />
            <Textarea
              placeholder="Description / scope"
              value={form.description}
              onChange={(e) =>
                setForm((f) => ({ ...f, description: e.target.value }))
              }
            />
            <Textarea
              placeholder="Acceptance criteria"
              value={form.acceptanceCriteria}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  acceptanceCriteria: e.target.value,
                }))
              }
            />
            <Input
              placeholder="Required skills (comma-separated)"
              value={form.skills}
              onChange={(e) =>
                setForm((f) => ({ ...f, skills: e.target.value }))
              }
            />
            <div className="grid grid-cols-3 gap-2">
              <Input
                type="number"
                placeholder="Dev budget"
                value={form.developerBudget}
                onChange={(e) =>
                  setForm((f) => ({ ...f, developerBudget: e.target.value }))
                }
              />
              <Input
                type="number"
                placeholder="Days"
                value={form.estimatedDays}
                onChange={(e) =>
                  setForm((f) => ({ ...f, estimatedDays: e.target.value }))
                }
              />
              <Input
                type="date"
                value={form.deadline}
                onChange={(e) =>
                  setForm((f) => ({ ...f, deadline: e.target.value }))
                }
              />
            </div>
            {form.packageType !== "sprint" ? (
              <div className="max-h-40 overflow-y-auto rounded border p-2 text-xs">
                {selectableTasks.length === 0 ? (
                  <p className="text-muted-foreground">No eligible tasks</p>
                ) : (
                  selectableTasks.map((t) => {
                    const checked = form.taskIds.includes(t.id);
                    return (
                      <label
                        key={t.id}
                        className="mb-1 flex cursor-pointer items-center gap-2"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setForm((f) => ({
                              ...f,
                              taskIds: checked
                                ? f.taskIds.filter((id) => id !== t.id)
                                : [...f.taskIds, t.id],
                            }))
                          }
                        />
                        <span>{t.title}</span>
                      </label>
                    );
                  })
                )}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Complete sprint packages include all eligible tasks in the
                selected sprint ({selectableTasks.length} tasks).
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button disabled={busy === "create"} onClick={() => void createDraft()}>
              {busy === "create" ? "Creating…" : "Create draft"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(previewPkg)}
        onOpenChange={(o) => !o && setPreviewPkg(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Publish work package</DialogTitle>
            <DialogDescription>
              Conflicts must be resolved before publication. Internal assignees
              are never silently removed.
            </DialogDescription>
          </DialogHeader>
          {previewConflicts.length > 0 ? (
            <div className="space-y-2 text-sm">
              <p className="font-medium text-amber-700 dark:text-amber-400">
                {previewConflicts.length} internal assignment conflict(s)
              </p>
              <ul className="list-disc pl-5 text-xs text-muted-foreground">
                {previewConflicts.map((c) => (
                  <li key={c.taskId}>
                    Task {c.taskId.slice(0, 8)}…
                    {c.assigneeName ? ` · ${c.assigneeName}` : ""}
                  </li>
                ))}
              </ul>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={releaseConfirm}
                  onChange={(e) => setReleaseConfirm(e.target.checked)}
                />
                I confirm releasing these internal assignments to the marketplace
              </label>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              No internal assignment conflicts detected.
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewPkg(null)}>
              Cancel
            </Button>
            <Button
              disabled={
                busy !== null ||
                (previewConflicts.length > 0 && !releaseConfirm) ||
                !previewPkg
              }
              onClick={() => {
                if (!previewPkg) return;
                void runTransition(previewPkg, "publish", {
                  releaseInternalAssignments:
                    previewConflicts.length > 0 && releaseConfirm,
                  reason: "Released for marketplace publish",
                });
              }}
            >
              Publish opportunity
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
