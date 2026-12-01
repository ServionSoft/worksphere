"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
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
  reorderApiSprints,
  type Sprint,
} from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import { formatDate } from "@/lib/format";
import type { Milestone, Project, Task } from "@/lib/types";
import { useWorkspaceStore } from "@/lib/workspace-store";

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
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftDesc, setDraftDesc] = useState("");
  const [draftMilestoneId, setDraftMilestoneId] = useState("");
  const [draftStart, setDraftStart] = useState("");
  const [draftEnd, setDraftEnd] = useState("");

  const approvedMilestones = useMemo(
    () =>
      milestones.filter(
        (m) =>
          m.projectId === project.id &&
          m.planStatus !== "archived" &&
          (m.planStatus === "approved" || !m.planStatus)
      ),
    [milestones, project.id]
  );

  const selected =
    sprints.find((s) => s.id === selectedId) ?? sprints[0] ?? null;

  const sprintTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.sprintId === selected?.id && !t.parentId)
        .sort((a, b) => a.order - b.order),
    [tasks, selected?.id]
  );

  const unassigned = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.projectId === project.id &&
          !t.parentId &&
          !t.sprintId &&
          (!selected || t.milestoneId === selected.milestoneId)
      ),
    [tasks, project.id, selected]
  );

  const reload = useCallback(async () => {
    if (!isApiDataSource() || !workspaceId) return;
    try {
      const rows = await listApiProjectSprints(workspaceId, project.id);
      setSprints(rows);
      if (selectedId && !rows.some((r) => r.id === selectedId)) {
        setSelectedId(rows[0]?.id ?? null);
      } else if (!selectedId && rows[0]) {
        setSelectedId(rows[0].id);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load sprints");
    }
  }, [workspaceId, project.id, selectedId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (!draftMilestoneId && approvedMilestones[0]) {
      setDraftMilestoneId(approvedMilestones[0].id);
    }
  }, [approvedMilestones, draftMilestoneId]);

  async function onCreate() {
    if (!workspaceId || !draftName.trim() || !draftMilestoneId) {
      toast.error("Name and milestone are required");
      return;
    }
    setBusy("create");
    try {
      const row = await createApiSprint(workspaceId, project.id, {
        milestoneId: draftMilestoneId,
        name: draftName.trim(),
        description: draftDesc,
        startDate: draftStart || null,
        endDate: draftEnd || null,
      });
      setDraftName("");
      setDraftDesc("");
      setSelectedId(row.id);
      toast.success("Sprint created");
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Create failed");
    } finally {
      setBusy(null);
    }
  }

  async function onSaveSelected() {
    if (!workspaceId || !selected) return;
    setBusy("save");
    try {
      await patchApiSprint(workspaceId, selected.id, {
        name: selected.name,
        description: selected.description,
        milestoneId: selected.milestoneId,
        startDate: selected.startDate,
        endDate: selected.endDate,
        status: selected.status,
      });
      toast.success("Sprint saved");
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(null);
    }
  }

  async function onDelete(id: string) {
    if (!workspaceId) return;
    if (!window.confirm("Delete this sprint? Tasks will be unlinked, not deleted.")) {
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

  async function onReorder(id: string, dir: -1 | 1) {
    if (!workspaceId) return;
    const ids = sprints.map((s) => s.id);
    const idx = ids.indexOf(id);
    const swap = idx + dir;
    if (idx < 0 || swap < 0 || swap >= ids.length) return;
    const next = [...ids];
    [next[idx], next[swap]] = [next[swap], next[idx]];
    setBusy(`reorder-${id}`);
    try {
      const rows = await reorderApiSprints(workspaceId, project.id, next);
      setSprints(rows);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reorder failed");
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
      toast.success(sprintId ? "Task moved to sprint" : "Task unlinked from sprint");
      setWorkspaceId(workspaceId);
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Move failed");
    } finally {
      setBusy(null);
    }
  }

  function patchSelected(patch: Partial<Sprint>) {
    if (!selected) return;
    setSprints((prev) =>
      prev.map((s) => (s.id === selected.id ? { ...s, ...patch } : s))
    );
  }

  if (!isApiDataSource()) {
    return (
      <SectionCard title="Sprints">
        <p className="text-sm text-muted-foreground">Requires API mode.</p>
      </SectionCard>
    );
  }

  const suggestedCount = sprints.filter((s) => s.planStatus === "suggested").length;

  return (
    <div className="flex flex-col gap-4">
      <SectionCard
        title="Sprints"
        description="Internal execution cycles under contractual milestones. Edits never change the approved baseline."
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={Boolean(busy) || approvedMilestones.length === 0}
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
        {!project.activeBaselineId && !project.productionPlanBaselineId ? (
          <p className="text-sm text-amber-900">
            A contract baseline is required before creating sprints.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Hierarchy: Project → Milestone → Sprint → Task → Subtask. Clients never
            see sprint names or task breakdowns.
          </p>
        )}
      </SectionCard>

      <div className="grid gap-4 lg:grid-cols-[minmax(240px,320px)_1fr]">
        <SectionCard
          title="Sprint list"
          action={
            <Button size="sm" variant="outline" onClick={() => void reload()}>
              Refresh
            </Button>
          }
          bodyClassName="p-0"
        >
          <ul className="divide-y divide-border">
            {sprints.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  className={`flex w-full flex-col gap-1 px-4 py-3 text-left hover:bg-muted/40 ${
                    selected?.id === s.id ? "bg-muted/60" : ""
                  }`}
                  onClick={() => setSelectedId(s.id)}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="line-clamp-1 text-sm font-medium">
                      #{s.sprintNumber} {s.name}
                    </span>
                    <Badge variant="outline" className="text-[10px] capitalize">
                      {s.planStatus}
                    </Badge>
                  </div>
                  <span className="text-xs capitalize text-muted-foreground">
                    {s.status} · {s.progress}% · {s.doneTaskCount}/{s.taskCount}{" "}
                    tasks
                  </span>
                </button>
                <div className="flex gap-1 px-3 pb-2">
                  <Button
                    size="xs"
                    variant="ghost"
                    disabled={Boolean(busy)}
                    onClick={() => void onReorder(s.id, -1)}
                  >
                    <ArrowUp className="size-3.5" />
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    disabled={Boolean(busy)}
                    onClick={() => void onReorder(s.id, 1)}
                  >
                    <ArrowDown className="size-3.5" />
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
              </li>
            ))}
            {sprints.length === 0 ? (
              <li className="px-4 py-8 text-center text-sm text-muted-foreground">
                No sprints yet.
              </li>
            ) : null}
          </ul>
        </SectionCard>

        <div className="flex flex-col gap-4">
          {selected ? (
            <SectionCard
              title="Edit sprint"
              action={
                <Button
                  size="sm"
                  disabled={Boolean(busy)}
                  onClick={() => void onSaveSelected()}
                >
                  Save
                </Button>
              }
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-xs sm:col-span-2">
                  Name
                  <Input
                    value={selected.name}
                    onChange={(e) => patchSelected({ name: e.target.value })}
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs sm:col-span-2">
                  Description
                  <Textarea
                    rows={3}
                    value={selected.description}
                    onChange={(e) =>
                      patchSelected({ description: e.target.value })
                    }
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs">
                  Milestone
                  <select
                    className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                    value={selected.milestoneId}
                    onChange={(e) =>
                      patchSelected({ milestoneId: e.target.value })
                    }
                  >
                    {approvedMilestones.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-xs">
                  Status
                  <select
                    className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                    value={selected.status}
                    onChange={(e) => patchSelected({ status: e.target.value })}
                  >
                    {["planned", "active", "completed", "cancelled"].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-xs">
                  Start
                  <Input
                    type="date"
                    value={selected.startDate ?? ""}
                    onChange={(e) =>
                      patchSelected({ startDate: e.target.value || null })
                    }
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs">
                  End
                  <Input
                    type="date"
                    value={selected.endDate ?? ""}
                    onChange={(e) =>
                      patchSelected({ endDate: e.target.value || null })
                    }
                  />
                </label>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Baseline {selected.productionPlanBaselineId.slice(0, 8)}…
                {selected.startDate || selected.endDate
                  ? ` · ${selected.startDate ? formatDate(selected.startDate) : "—"} → ${
                      selected.endDate ? formatDate(selected.endDate) : "—"
                    }`
                  : ""}
              </p>
            </SectionCard>
          ) : null}

          <SectionCard title="Create sprint">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs sm:col-span-2">
                Name
                <Input
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder="Sprint 1 — Discovery"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs sm:col-span-2">
                Description
                <Textarea
                  rows={2}
                  value={draftDesc}
                  onChange={(e) => setDraftDesc(e.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                Milestone
                <select
                  className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                  value={draftMilestoneId}
                  onChange={(e) => setDraftMilestoneId(e.target.value)}
                >
                  {approvedMilestones.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex items-end">
                <Button
                  size="sm"
                  disabled={Boolean(busy)}
                  onClick={() => void onCreate()}
                >
                  <Plus className="size-3.5" />
                  Add sprint
                </Button>
              </div>
              <label className="flex flex-col gap-1 text-xs">
                Start
                <Input
                  type="date"
                  value={draftStart}
                  onChange={(e) => setDraftStart(e.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                End
                <Input
                  type="date"
                  value={draftEnd}
                  onChange={(e) => setDraftEnd(e.target.value)}
                />
              </label>
            </div>
          </SectionCard>

          {selected ? (
            <SectionCard title="Tasks in sprint">
              <ul className="space-y-2">
                {sprintTasks.map((t) => (
                  <li
                    key={t.id}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <span className="line-clamp-1">{t.title}</span>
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
                  <li className="text-sm text-muted-foreground">
                    No tasks linked. Assign from unassigned list below.
                  </li>
                ) : null}
              </ul>
              {unassigned.length > 0 ? (
                <div className="mt-4 border-t border-border pt-3">
                  <p className="mb-2 text-xs font-medium text-muted-foreground">
                    Unassigned (same milestone)
                  </p>
                  <ul className="space-y-2">
                    {unassigned.slice(0, 12).map((t) => (
                      <li
                        key={t.id}
                        className="flex items-center justify-between gap-2 text-sm"
                      >
                        <span className="line-clamp-1">{t.title}</span>
                        <Button
                          size="xs"
                          variant="outline"
                          disabled={Boolean(busy)}
                          onClick={() => void onMoveTask(t, selected.id)}
                        >
                          Move here
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </SectionCard>
          ) : null}
        </div>
      </div>
    </div>
  );
}
