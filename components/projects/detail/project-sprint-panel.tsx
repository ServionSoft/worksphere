"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { AdminOverrideBanner } from "@/components/projects/detail/admin-override-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SectionCard } from "@/components/shared/section-card";
import { TaskStatusBadge } from "@/components/shared/status-badge";
import {
  approveApiSprints,
  createApiSprint,
  deleteApiSprint,
  generateApiSprints,
  listApiProjectSprints,
  moveApiTaskSprint,
  patchApiSprint,
  type Sprint,
} from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import { formatShortDate } from "@/lib/format";
import type { Milestone, Project, Task } from "@/lib/types";
import { useWorkspaceStore } from "@/lib/workspace-store";
import { cn } from "@/lib/utils";

export function ProjectSprintPanel({
  project,
  milestones,
}: {
  project: Project;
  milestones: Milestone[];
}) {
  const { workspaceId, tasks, setWorkspaceId } = useWorkspaceStore();
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [milestoneId, setMilestoneId] = useState<string | null>(null);
  const [openSprintId, setOpenSprintId] = useState<string | null>(null);
  const [editingSprintId, setEditingSprintId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftDesc, setDraftDesc] = useState("");
  const [draftStart, setDraftStart] = useState("");
  const [draftEnd, setDraftEnd] = useState("");

  const planMilestones = useMemo(
    () =>
      milestones
        .filter(
          (m) => m.projectId === project.id && m.planStatus !== "archived"
        )
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [milestones, project.id]
  );

  const selectedMilestone =
    planMilestones.find((m) => m.id === milestoneId) ??
    planMilestones[0] ??
    null;

  const milestoneSprints = useMemo(() => {
    if (!selectedMilestone) return [];
    return sprints
      .filter((s) => s.milestoneId === selectedMilestone.id)
      .sort((a, b) => a.sprintNumber - b.sprintNumber);
  }, [sprints, selectedMilestone]);

  const reload = useCallback(async () => {
    if (!isApiDataSource() || !workspaceId) return;
    try {
      const rows = await listApiProjectSprints(workspaceId, project.id);
      setSprints(rows);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load sprints");
    }
  }, [workspaceId, project.id]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (!milestoneId && planMilestones[0]) {
      setMilestoneId(planMilestones[0].id);
    }
  }, [planMilestones, milestoneId]);

  // Changing milestone collapses sprints (clean accordion)
  useEffect(() => {
    setOpenSprintId(null);
    setEditingSprintId(null);
    setShowAdd(false);
  }, [selectedMilestone?.id]);

  function tasksForSprint(sprintId: string) {
    return tasks
      .filter((t) => t.sprintId === sprintId && !t.parentId)
      .sort((a, b) => a.order - b.order);
  }

  function unassignedForMilestone(m: Milestone) {
    return tasks.filter(
      (t) =>
        t.projectId === project.id &&
        t.milestoneId === m.id &&
        !t.parentId &&
        !t.sprintId
    );
  }

  async function onCreate() {
    if (!workspaceId || !draftName.trim() || !selectedMilestone) {
      toast.error("Pick a milestone and enter a sprint name");
      return;
    }
    setBusy("create");
    try {
      const row = await createApiSprint(workspaceId, project.id, {
        milestoneId: selectedMilestone.id,
        name: draftName.trim(),
        description: draftDesc,
        startDate: draftStart || null,
        endDate: draftEnd || null,
      });
      setDraftName("");
      setDraftDesc("");
      setDraftStart("");
      setDraftEnd("");
      setShowAdd(false);
      setOpenSprintId(row.id);
      toast.success("Sprint created");
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Create failed");
    } finally {
      setBusy(null);
    }
  }

  async function onDelete(id: string) {
    if (!workspaceId) return;
    if (
      !window.confirm(
        "Delete this sprint? Tasks will be unlinked, not deleted."
      )
    ) {
      return;
    }
    setBusy(`del-${id}`);
    try {
      await deleteApiSprint(workspaceId, id);
      if (openSprintId === id) setOpenSprintId(null);
      toast.success("Sprint deleted");
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusy(null);
    }
  }

  async function onGenerate(mode: "append" | "replace_suggested") {
    if (!workspaceId) return;
    setBusy("generate");
    try {
      const result = await generateApiSprints(workspaceId, project.id, {
        mode,
        persist: true,
      });
      const created = result.createdCount ?? result.sprints.length;
      const tasksLinked = result.tasksLinked ?? 0;
      if (created > 0) {
        toast.success(
          result.message ||
            `Suggested ${created} sprint(s) — approve drafts to activate`
        );
      } else if (tasksLinked > 0) {
        toast.success(
          result.message ||
            `Linked ${tasksLinked} task(s) into existing sprints`
        );
      } else {
        toast.message(
          result.message ||
            "Sprints already set. Expand a sprint to see tasks, or generate tasks first."
        );
      }
      await reload();
      if (workspaceId) setWorkspaceId(workspaceId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Generate failed");
    } finally {
      setBusy(null);
    }
  }

  async function onApproveDrafts() {
    if (!workspaceId) return;
    setBusy("approve");
    try {
      const rows = await approveApiSprints(workspaceId, project.id);
      setSprints(rows);
      toast.success("Suggested sprints approved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Approve failed");
    } finally {
      setBusy(null);
    }
  }

  async function onMoveTask(task: Task, sprintId: string | null) {
    if (!workspaceId) return;
    setBusy(`move-${task.id}`);
    try {
      await moveApiTaskSprint(workspaceId, task.id, sprintId);
      toast.success(
        sprintId ? "Task moved to sprint" : "Task unlinked from sprint"
      );
      setWorkspaceId(workspaceId);
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Move failed");
    } finally {
      setBusy(null);
    }
  }

  async function onSaveSprint(sprint: Sprint) {
    if (!workspaceId) return;
    setBusy(`save-${sprint.id}`);
    try {
      await patchApiSprint(workspaceId, sprint.id, {
        name: sprint.name,
        description: sprint.description,
        milestoneId: sprint.milestoneId,
        startDate: sprint.startDate,
        endDate: sprint.endDate,
        status: sprint.status,
      });
      toast.success("Sprint saved");
      setEditingSprintId(null);
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(null);
    }
  }

  function patchSprint(id: string, patch: Partial<Sprint>) {
    setSprints((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...patch } : s))
    );
  }

  if (!isApiDataSource()) {
    return (
      <SectionCard title="Sprints">
        <p className="text-sm text-muted-foreground">Requires API mode.</p>
      </SectionCard>
    );
  }

  const suggestedCount = sprints.filter(
    (s) => s.planStatus === "suggested"
  ).length;
  const unassigned = selectedMilestone
    ? unassignedForMilestone(selectedMilestone)
    : [];

  return (
    <div className="flex flex-col gap-4">
      <AdminOverrideBanner
        projectId={project.id}
        onAuthorized={() => void reload()}
      />
    <div className="grid gap-4 lg:grid-cols-[minmax(200px,260px)_1fr]">
      <SectionCard title="Milestones" bodyClassName="p-0">
        <ul className="divide-y divide-border">
          {planMilestones.map((m) => {
            const count = sprints.filter((s) => s.milestoneId === m.id).length;
            const active = selectedMilestone?.id === m.id;
            return (
              <li key={m.id}>
                <button
                  type="button"
                  className={cn(
                    "flex w-full flex-col gap-0.5 px-3.5 py-2.5 text-left transition-colors hover:bg-muted/40",
                    active && "bg-sky-500/10"
                  )}
                  onClick={() => setMilestoneId(m.id)}
                >
                  <span className="line-clamp-1 text-sm font-medium">
                    {m.title}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {count} sprint{count === 1 ? "" : "s"}
                  </span>
                </button>
              </li>
            );
          })}
          {planMilestones.length === 0 ? (
            <li className="px-4 py-8 text-center text-sm text-muted-foreground">
              No milestones yet.
            </li>
          ) : null}
        </ul>
      </SectionCard>

      <div className="flex flex-col gap-3">
        {!selectedMilestone ? (
          <SectionCard title="Sprints">
            <p className="text-sm text-muted-foreground">
              Select a milestone.
            </p>
          </SectionCard>
        ) : (
          <SectionCard
            title={selectedMilestone.title}
            description={`${milestoneSprints.length} sprint${milestoneSprints.length === 1 ? "" : "s"} · click to expand tasks`}
            action={
              <div className="flex flex-wrap gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={Boolean(busy) || planMilestones.length === 0}
                  onClick={() => void onGenerate("append")}
                >
                  {busy === "generate" ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="size-3.5" />
                  )}
                  Suggest
                </Button>
                {suggestedCount > 0 ? (
                  <Button
                    size="sm"
                    disabled={Boolean(busy)}
                    onClick={() => void onApproveDrafts()}
                  >
                    Approve ({suggestedCount})
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowAdd((v) => !v)}
                >
                  <Plus className="size-3.5" />
                  Add
                </Button>
              </div>
            }
            bodyClassName="p-0"
          >
            {milestoneSprints.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                No sprints yet — Suggest or Add.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {milestoneSprints.map((s) => {
                  const open = openSprintId === s.id;
                  const editing = editingSprintId === s.id;
                  const sprintTasks = tasksForSprint(s.id);
                  const done = sprintTasks.filter(
                    (t) => t.status === "done"
                  ).length;

                  return (
                    <li key={s.id}>
                      <div
                        className={cn(
                          "flex w-full items-center gap-2 px-3.5 py-2.5",
                          open && "bg-sky-500/[0.04]"
                        )}
                      >
                        <button
                          type="button"
                          className="flex min-w-0 flex-1 items-center gap-2 text-left hover:opacity-90"
                          onClick={() =>
                            setOpenSprintId((prev) =>
                              prev === s.id ? null : s.id
                            )
                          }
                          aria-expanded={open}
                        >
                          {open ? (
                            <ChevronDown className="size-4 shrink-0 text-sky-700" />
                          ) : (
                            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-sm font-semibold">
                                #{s.sprintNumber}{" "}
                                {s.name.replace(/^Sprint:\s*/i, "")}
                              </span>
                              <Badge
                                variant="outline"
                                className="text-[10px] capitalize"
                              >
                                {s.planStatus}
                              </Badge>
                            </div>
                            <p className="text-[11px] tabular-nums text-muted-foreground">
                              {done}/{sprintTasks.length} done
                              {s.startDate || s.endDate
                                ? ` · ${s.startDate ? formatShortDate(s.startDate) : "—"} → ${
                                    s.endDate
                                      ? formatShortDate(s.endDate)
                                      : "—"
                                  }`
                                : ""}
                            </p>
                          </div>
                        </button>
                        <Button
                          size="xs"
                          variant="ghost"
                          title="Edit sprint"
                          onClick={() => {
                            setOpenSprintId(s.id);
                            setEditingSprintId((prev) =>
                              prev === s.id ? null : s.id
                            );
                          }}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          size="xs"
                          variant="ghost"
                          disabled={Boolean(busy)}
                          onClick={() => void onDelete(s.id)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>

                      {open ? (
                        <div className="border-t border-border bg-muted/10 px-3.5 py-3">
                          {editing ? (
                            <div className="mb-3 grid gap-2 rounded-md border border-border bg-card p-3 sm:grid-cols-2">
                              <label className="grid gap-1 text-xs sm:col-span-2">
                                Name
                                <Input
                                  value={s.name}
                                  onChange={(e) =>
                                    patchSprint(s.id, {
                                      name: e.target.value,
                                    })
                                  }
                                />
                              </label>
                              <label className="grid gap-1 text-xs sm:col-span-2">
                                Description
                                <Textarea
                                  rows={2}
                                  value={s.description}
                                  onChange={(e) =>
                                    patchSprint(s.id, {
                                      description: e.target.value,
                                    })
                                  }
                                />
                              </label>
                              <label className="grid gap-1 text-xs">
                                Start
                                <Input
                                  type="date"
                                  value={s.startDate ?? ""}
                                  onChange={(e) =>
                                    patchSprint(s.id, {
                                      startDate: e.target.value || null,
                                    })
                                  }
                                />
                              </label>
                              <label className="grid gap-1 text-xs">
                                End
                                <Input
                                  type="date"
                                  value={s.endDate ?? ""}
                                  onChange={(e) =>
                                    patchSprint(s.id, {
                                      endDate: e.target.value || null,
                                    })
                                  }
                                />
                              </label>
                              <div className="flex gap-2 sm:col-span-2">
                                <Button
                                  size="sm"
                                  disabled={Boolean(busy)}
                                  onClick={() => void onSaveSprint(s)}
                                >
                                  Save
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setEditingSprintId(null)}
                                >
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          ) : null}

                          <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
                            {sprintTasks.map((t) => (
                              <li
                                key={t.id}
                                className="flex items-center justify-between gap-2 px-3 py-2"
                              >
                                <div className="min-w-0">
                                  <p className="truncate text-sm">{t.title}</p>
                                  {t.assigneeName ? (
                                    <p className="truncate text-[11px] text-muted-foreground">
                                      {t.assigneeName}
                                    </p>
                                  ) : null}
                                </div>
                                <div className="flex shrink-0 items-center gap-1.5">
                                  <TaskStatusBadge status={t.status} />
                                  <Button
                                    size="xs"
                                    variant="ghost"
                                    disabled={Boolean(busy)}
                                    onClick={() => void onMoveTask(t, null)}
                                  >
                                    Unlink
                                  </Button>
                                </div>
                              </li>
                            ))}
                            {sprintTasks.length === 0 ? (
                              <li className="px-3 py-4 text-center text-sm text-muted-foreground">
                                No tasks in this sprint.
                              </li>
                            ) : null}
                          </ul>

                          {unassigned.length > 0 ? (
                            <div className="mt-3">
                              <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                                Unassigned · this milestone
                              </p>
                              <ul className="space-y-1">
                                {unassigned.map((t) => (
                                  <li
                                    key={t.id}
                                    className="flex items-center justify-between gap-2 rounded-md border border-dashed border-border px-2.5 py-1.5 text-sm"
                                  >
                                    <span className="line-clamp-1">
                                      {t.title}
                                    </span>
                                    <Button
                                      size="xs"
                                      variant="outline"
                                      disabled={Boolean(busy)}
                                      onClick={() => void onMoveTask(t, s.id)}
                                    >
                                      Add
                                    </Button>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}

            {showAdd ? (
              <div className="border-t border-border px-3.5 py-3">
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="grid gap-1 text-xs sm:col-span-2">
                    Name
                    <Input
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      placeholder="Sprint name"
                      autoFocus
                    />
                  </label>
                  <label className="grid gap-1 text-xs">
                    Start
                    <Input
                      type="date"
                      value={draftStart}
                      onChange={(e) => setDraftStart(e.target.value)}
                    />
                  </label>
                  <label className="grid gap-1 text-xs">
                    End
                    <Input
                      type="date"
                      value={draftEnd}
                      onChange={(e) => setDraftEnd(e.target.value)}
                    />
                  </label>
                  <label className="grid gap-1 text-xs sm:col-span-2">
                    Description
                    <Textarea
                      rows={2}
                      value={draftDesc}
                      onChange={(e) => setDraftDesc(e.target.value)}
                    />
                  </label>
                  <div className="flex gap-2 sm:col-span-2">
                    <Button
                      size="sm"
                      disabled={Boolean(busy)}
                      onClick={() => void onCreate()}
                    >
                      <Plus className="size-3.5" />
                      Create
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setShowAdd(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              </div>
            ) : null}
          </SectionCard>
        )}
      </div>
    </div>
    </div>
  );
}
