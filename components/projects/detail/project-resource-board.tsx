"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SectionCard } from "@/components/shared/section-card";
import {
  assignApiTask,
  getApiAssigneeSuggestions,
  getApiAssignmentHistory,
  getApiResourceBoard,
  unassignApiTask,
  type AssigneeSuggestion,
  type ResourceBoard,
  type ResourceBoardDeveloper,
} from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import type { Project } from "@/lib/types";
import { useWorkspaceStore } from "@/lib/workspace-store";

export function ProjectResourceBoard({ project }: { project: Project }) {
  const { workspaceId, setWorkspaceId } = useWorkspaceStore();
  const [board, setBoard] = useState<ResourceBoard | null>(null);
  const [skill, setSkill] = useState("");
  const [availability, setAvailability] = useState("");
  const [sprintId, setSprintId] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [selectedDev, setSelectedDev] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [suggestions, setSuggestions] = useState<AssigneeSuggestion[]>([]);
  const [history, setHistory] = useState<
    Array<{
      id: string;
      eventType: string;
      fromName: string | null;
      toName: string | null;
      actorName: string;
      note: string;
      createdAt: string;
    }>
  >([]);

  const reload = useCallback(async () => {
    if (!isApiDataSource() || !workspaceId) return;
    try {
      const data = await getApiResourceBoard(workspaceId, {
        projectId: project.id,
        skill: skill.trim() || undefined,
        availability: availability || undefined,
        sprintId: sprintId || undefined,
      });
      setBoard(data);
      if (!selectedDev && data.developers[0]) {
        setSelectedDev(data.developers[0].profileId);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load board");
    }
  }, [workspaceId, project.id, skill, availability, sprintId, selectedDev]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const developer: ResourceBoardDeveloper | null = useMemo(() => {
    if (!board) return null;
    return (
      board.developers.find((d) => d.profileId === selectedDev) ??
      board.developers[0] ??
      null
    );
  }, [board, selectedDev]);

  async function loadSuggestions(taskId: string) {
    if (!workspaceId) return;
    setSelectedTaskId(taskId);
    setBusy(`suggest-${taskId}`);
    try {
      const data = await getApiAssigneeSuggestions(workspaceId, taskId);
      setSuggestions(data.suggestions);
      const hist = await getApiAssignmentHistory(workspaceId, taskId);
      setHistory(hist);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Suggestions failed");
    } finally {
      setBusy(null);
    }
  }

  async function assign(
    taskId: string,
    assigneeProfileId: string,
    resolveConflict?: "override" | "release_marketplace"
  ) {
    if (!workspaceId) return;
    setBusy(`assign-${taskId}`);
    try {
      await assignApiTask(workspaceId, taskId, {
        assigneeProfileId,
        note: note.trim() || undefined,
        resolveConflict,
      });
      toast.success("Task assigned");
      setNote("");
      setWorkspaceId(workspaceId);
      await reload();
      await loadSuggestions(taskId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Assign failed";
      if (/marketplace/i.test(msg) && !resolveConflict) {
        const release = window.confirm(
          `${msg}\n\nOK = release marketplace award then assign\nCancel = abort`
        );
        if (release) {
          await assign(taskId, assigneeProfileId, "release_marketplace");
          return;
        }
      }
      toast.error(msg);
    } finally {
      setBusy(null);
    }
  }

  async function unassign(taskId: string) {
    if (!workspaceId) return;
    setBusy(`unassign-${taskId}`);
    try {
      await unassignApiTask(workspaceId, taskId, note.trim() || undefined);
      toast.success("Assignment removed");
      setWorkspaceId(workspaceId);
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unassign failed");
    } finally {
      setBusy(null);
    }
  }

  if (!isApiDataSource()) {
    return (
      <SectionCard title="Resource allocation">
        <p className="text-sm text-muted-foreground">Requires API mode.</p>
      </SectionCard>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <SectionCard
        title="Resource allocation"
        description="Internal developers only. Marketplace awards stay on the Marketplace path — do not bypass bid/award/acceptance."
        action={
          <Button size="sm" variant="outline" disabled={Boolean(busy)} onClick={() => void reload()}>
            {busy?.startsWith("suggest") ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : null}
            Refresh
          </Button>
        }
      >
        <div className="flex flex-wrap gap-2">
          <Input
            className="max-w-[160px]"
            placeholder="Filter skill"
            value={skill}
            onChange={(e) => setSkill(e.target.value)}
          />
          <select
            className="h-9 rounded-md border border-input bg-background px-2 text-sm"
            value={availability}
            onChange={(e) => setAvailability(e.target.value)}
          >
            <option value="">Any availability</option>
            <option value="available">available</option>
            <option value="limited">limited</option>
            <option value="unavailable">unavailable</option>
          </select>
          <Input
            className="max-w-[280px]"
            placeholder="Sprint UUID filter (optional)"
            value={sprintId}
            onChange={(e) => setSprintId(e.target.value.trim())}
          />
          {board ? (
            <Badge variant="secondary">
              {board.overloadedCount} overloaded · {board.developers.length}{" "}
              developers
            </Badge>
          ) : null}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Workload uses open task counts and estimated hours (heuristic). No
          calendar sync.
        </p>
      </SectionCard>

      <div className="grid gap-4 lg:grid-cols-[minmax(220px,280px)_1fr]">
        <SectionCard title="Developers" bodyClassName="p-0">
          <ul className="divide-y divide-border">
            {(board?.developers ?? []).map((d) => (
              <li key={d.profileId}>
                <button
                  type="button"
                  className={`flex w-full flex-col gap-1 px-4 py-3 text-left hover:bg-muted/40 ${
                    developer?.profileId === d.profileId ? "bg-muted/60" : ""
                  }`}
                  onClick={() => setSelectedDev(d.profileId)}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">{d.name}</span>
                    {d.workload.overloaded ? (
                      <Badge variant="destructive" className="text-[10px]">
                        overloaded
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px] capitalize">
                        {d.availability}
                      </Badge>
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {d.workload.openTasks} open · {d.workload.estimatedHours}h ·{" "}
                    {d.workload.upcomingDeadlines} due ≤14d
                  </span>
                  <span className="line-clamp-1 text-[11px] text-muted-foreground">
                    {d.skills.slice(0, 4).join(", ")}
                  </span>
                </button>
              </li>
            ))}
            {!board?.developers.length ? (
              <li className="px-4 py-8 text-center text-sm text-muted-foreground">
                No verified workspace developers.
              </li>
            ) : null}
          </ul>
        </SectionCard>

        <div className="flex flex-col gap-4">
          {developer ? (
            <SectionCard title={`${developer.name} — assignments`}>
              <ul className="space-y-2">
                {developer.assignments.map((a) => (
                  <li
                    key={a.taskId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm"
                  >
                    <div>
                      <p className="font-medium">{a.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {a.status}
                        {a.dueDate ? ` · due ${a.dueDate}` : ""}
                        {a.sprintName ? ` · ${a.sprintName}` : ""}
                        {a.estimatedHours != null
                          ? ` · ${a.estimatedHours}h`
                          : ""}
                      </p>
                    </div>
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={Boolean(busy)}
                      onClick={() => void unassign(a.taskId)}
                    >
                      Unassign
                    </Button>
                  </li>
                ))}
                {!developer.assignments.length ? (
                  <li className="text-sm text-muted-foreground">
                    No open assignments for this project filter.
                  </li>
                ) : null}
              </ul>
            </SectionCard>
          ) : null}

          <SectionCard title="Unassigned tasks">
            <ul className="space-y-2">
              {(board?.unassignedTasks ?? []).map((t) => (
                <li
                  key={t.taskId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm"
                >
                  <div>
                    <p className="font-medium">{t.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {t.milestoneTitle ?? "No milestone"}
                      {t.requiredSkills.length
                        ? ` · skills: ${t.requiredSkills.join(", ")}`
                        : ""}
                    </p>
                  </div>
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={Boolean(busy)}
                    onClick={() => void loadSuggestions(t.taskId)}
                  >
                    Suggest
                  </Button>
                </li>
              ))}
              {!board?.unassignedTasks.length ? (
                <li className="text-sm text-muted-foreground">
                  No unassigned root tasks.
                </li>
              ) : null}
            </ul>
          </SectionCard>

          {selectedTaskId ? (
            <SectionCard title="Assign with suggestions">
              <Textarea
                rows={2}
                className="mb-3"
                placeholder="Internal assignment note (not visible to clients)"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <ul className="space-y-2">
                {suggestions.map((s) => (
                  <li
                    key={s.profileId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm"
                  >
                    <div>
                      <p className="font-medium">
                        {s.name}{" "}
                        <span className="text-xs text-muted-foreground">
                          score {s.score}
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {s.reasons.join(" · ")}
                      </p>
                    </div>
                    <Button
                      size="xs"
                      disabled={Boolean(busy)}
                      onClick={() => void assign(selectedTaskId, s.profileId)}
                    >
                      Assign
                    </Button>
                  </li>
                ))}
                {!suggestions.length ? (
                  <li className="text-sm text-muted-foreground">
                    No suggestions yet.
                  </li>
                ) : null}
              </ul>
              {history.length ? (
                <div className="mt-4 border-t border-border pt-3">
                  <p className="mb-2 text-xs font-medium text-muted-foreground">
                    Assignment history
                  </p>
                  <ul className="space-y-1 text-xs text-muted-foreground">
                    {history.slice(0, 8).map((h) => (
                      <li key={h.id}>
                        {h.eventType}: {h.fromName ?? "—"} → {h.toName ?? "—"}{" "}
                        by {h.actorName}
                        {h.note ? ` — ${h.note}` : ""}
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
