"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SectionCard } from "@/components/shared/section-card";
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

  useEffect(() => {
    if (
      openSprintId &&
      !milestoneSprints.some((s) => s.id === openSprintId)
    ) {
      setOpenSprintId(milestoneSprints[0]?.id ?? null);
    } else if (!openSprintId && milestoneSprints[0]) {
      setOpenSprintId(milestoneSprints[0].id);
    }
  }, [milestoneSprints, openSprintId]);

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
      toast.success(
        `Suggested ${result.sprints.length} sprint(s) — approve drafts to activate`
      );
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
      <SectionCard
        title="Sprints"
        description="Milestone → Sprint → Task"
        action={
          <div className="flex flex-wrap gap-2">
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
              Suggest sprints
            </Button>
            <Button
              size="sm"
              disabled={Boolean(busy) || suggestedCount === 0}
              onClick={() => void onApproveDrafts()}
            >
              Approve drafts ({suggestedCount})
            </Button>
          </div>
        }
      >
        <p className="text-sm text-muted-foreground">
          Pick a milestone on the left — its sprints and tasks open here.
        </p>
      </SectionCard>

      <div className="grid gap-4 lg:grid-cols-[minmax(220px,280px)_1fr]">
        <SectionCard title="Milestones" bodyClassName="p-0">
          <ul className="divide-y divide-border">
            {planMilestones.map((m) => {
              const count = sprints.filter(
                (s) => s.milestoneId === m.id
              ).length;
              const active = selectedMilestone?.id === m.id;
              return (
                <li key={m.id}>
                  <button
                    type="button"
                    className={cn(
                      "flex w-full flex-col gap-0.5 px-4 py-3 text-left hover:bg-muted/40",
                      active && "bg-sky-500/10"
                    )}
                    onClick={() => setMilestoneId(m.id)}
                  >
                    <span className="line-clamp-1 text-sm font-medium">
                      {m.title}
                    </span>
                    <span className="text-xs text-muted-foreground">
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

        <div className="flex flex-col gap-4">
          {!selectedMilestone ? (
            <SectionCard title="Sprints & tasks">
              <p className="text-sm text-muted-foreground">
                Select a milestone to see its sprints and tasks.
              </p>
            </SectionCard>
          ) : (
            <>
              <SectionCard
                title={selectedMilestone.title}
                description={`${milestoneSprints.length} sprint(s)`}
              >
                {milestoneSprints.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No sprints under this milestone yet. Suggest or create one.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {milestoneSprints.map((s) => {
                      const open = openSprintId === s.id;
                      const sprintTasks = tasksForSprint(s.id);
                      return (
                        <li
                          key={s.id}
                          className="overflow-hidden rounded-md border border-border"
                        >
                          <button
                            type="button"
                            className={cn(
                              "flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-muted/40",
                              open && "bg-sky-500/[0.06]"
                            )}
                            onClick={() =>
                              setOpenSprintId((prev) =>
                                prev === s.id ? null : s.id
                              )
                            }
                          >
                            {open ? (
                              <ChevronDown className="size-4 shrink-0 text-sky-700" />
                            ) : (
                              <ChevronRight className="size-4 shrink-0 text-sky-700" />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-semibold">
                                  #{s.sprintNumber} {s.name}
                                </span>
                                <Badge
                                  variant="outline"
                                  className="text-[10px] capitalize"
                                >
                                  {s.planStatus}
                                </Badge>
                                <Badge
                                  variant="secondary"
                                  className="text-[10px] capitalize"
                                >
                                  {s.status}
                                </Badge>
                              </div>
                              <p className="text-xs text-muted-foreground">
                                {sprintTasks.length} task
                                {sprintTasks.length === 1 ? "" : "s"}
                                {s.startDate || s.endDate
                                  ? ` · ${s.startDate ? formatShortDate(s.startDate) : "?"} → ${
                                      s.endDate
                                        ? formatShortDate(s.endDate)
                                        : "?"
                                    }`
                                  : ""}
                              </p>
                            </div>
                            <Button
                              size="xs"
                              variant="ghost"
                              disabled={Boolean(busy)}
                              onClick={(e) => {
                                e.stopPropagation();
                                void onDelete(s.id);
                              }}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </button>

                          {open ? (
                            <div className="space-y-3 border-t border-border bg-muted/10 px-3 py-3">
                              <div className="grid gap-2 sm:grid-cols-2">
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
                              </div>
                              <Button
                                size="sm"
                                disabled={Boolean(busy)}
                                onClick={() => void onSaveSprint(s)}
                              >
                                Save sprint
                              </Button>

                              <div>
                                <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                                  Tasks
                                </p>
                                <ul className="divide-y divide-border rounded-md border border-border bg-card">
                                  {sprintTasks.map((t) => (
                                    <li
                                      key={t.id}
                                      className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                                    >
                                      <span className="line-clamp-1">
                                        {t.title}
                                      </span>
                                      <Button
                                        size="xs"
                                        variant="outline"
                                        disabled={Boolean(busy)}
                                        onClick={() => void onMoveTask(t, null)}
                                      >
                                        Unlink
                                      </Button>
                                    </li>
                                  ))}
                                  {sprintTasks.length === 0 ? (
                                    <li className="px-3 py-3 text-sm text-muted-foreground">
                                      No tasks in this sprint.
                                    </li>
                                  ) : null}
                                </ul>
                              </div>
                            </div>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </SectionCard>

              {unassigned.length > 0 && openSprintId ? (
                <SectionCard title="Unassigned tasks (this milestone)">
                  <ul className="space-y-2">
                    {unassigned.map((t) => (
                      <li
                        key={t.id}
                        className="flex items-center justify-between gap-2 text-sm"
                      >
                        <span className="line-clamp-1">{t.title}</span>
                        <Button
                          size="xs"
                          variant="outline"
                          disabled={Boolean(busy)}
                          onClick={() => void onMoveTask(t, openSprintId)}
                        >
                          Move to open sprint
                        </Button>
                      </li>
                    ))}
                  </ul>
                </SectionCard>
              ) : null}

              <SectionCard title="Add sprint">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1 text-xs sm:col-span-2">
                    Name
                    <Input
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      placeholder={`Sprint under ${selectedMilestone.title}`}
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
                  <div className="sm:col-span-2">
                    <Button
                      size="sm"
                      disabled={Boolean(busy)}
                      onClick={() => void onCreate()}
                    >
                      <Plus className="size-3.5" />
                      Add sprint
                    </Button>
                  </div>
                </div>
              </SectionCard>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
