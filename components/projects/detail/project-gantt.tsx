"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { WorkspaceGantt } from "@/components/gantt/workspace-gantt";
import { AdminOverrideBanner } from "@/components/projects/detail/admin-override-banner";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/shared/section-card";
import {
  approveApiProductionPlan,
  approveApiSprints,
  assignApiTask,
  fetchAiStatus,
  generateApiAllProjectTasks,
  generateApiMilestones,
  generateApiSprints,
  getApiResourceBoard,
  listApiProjectSprints,
  patchApiSprint,
  unassignApiTask,
  type Sprint,
} from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import type { Project, Task } from "@/lib/types";
import { useWorkspaceStore } from "@/lib/workspace-store";
import type { GanttAssignee } from "@/components/gantt/workspace-gantt";

interface ProjectGanttProps {
  project: Project;
  tasks: Task[];
  /** Admin can drag bars; developer timeline is read-only. */
  interactive?: boolean;
  onOpenTask?: (taskId: string) => void;
  onOpenMilestone?: (milestoneId: string) => void;
}

type BusyKey =
  | "milestones"
  | "tasks"
  | "sprints"
  | "approve-sprints"
  | "approve-plan"
  | null;

export function ProjectGantt({
  project,
  tasks,
  interactive = false,
  onOpenTask,
  onOpenMilestone,
}: ProjectGanttProps) {
  const {
    milestones,
    workspace,
    workspaceId,
    developers,
    setWorkspaceId,
    refreshWorkspace: reloadWorkspaceData,
    updateTask,
  } = useWorkspaceStore();
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [boardAssignees, setBoardAssignees] = useState<GanttAssignee[]>([]);
  const [busy, setBusy] = useState<BusyKey>(null);
  const [assignBusyId, setAssignBusyId] = useState<string | null>(null);
  const [suggestBusyMilestoneId, setSuggestBusyMilestoneId] = useState<
    string | null
  >(null);

  const projectMilestones = useMemo(
    () => milestones.filter((m) => m.projectId === project.id),
    [milestones, project.id]
  );

  /** Fallback only — assign API expects profile_id (DeveloperProfile.userId), not developer_profiles.id. */
  const storeAssignees = useMemo(
    () =>
      developers
        .filter(
          (d) =>
            d.status === "verified" &&
            Boolean(d.userId) &&
            (!d.workspaceId || !workspaceId || d.workspaceId === workspaceId)
        )
        .map((d) => ({ id: d.userId, name: d.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [developers, workspaceId]
  );

  const assignees =
    boardAssignees.length > 0 ? boardAssignees : storeAssignees;

  useEffect(() => {
    if (!isApiDataSource() || !workspaceId || !interactive) {
      setBoardAssignees([]);
      return;
    }
    let cancelled = false;
    void getApiResourceBoard(workspaceId, { projectId: project.id })
      .then((board) => {
        if (cancelled) return;
        setBoardAssignees(
          board.developers
            .map((d) => ({ id: d.profileId, name: d.name }))
            .sort((a, b) => a.name.localeCompare(b.name))
        );
      })
      .catch(() => {
        if (!cancelled) setBoardAssignees([]);
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, project.id, interactive]);

  const reloadSprints = useCallback(async () => {
    if (!isApiDataSource() || !workspace?.id) {
      setSprints([]);
      return;
    }
    try {
      const rows = await listApiProjectSprints(workspace.id, project.id);
      setSprints(rows);
    } catch {
      setSprints([]);
    }
  }, [workspace?.id, project.id]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!isApiDataSource() || !workspace?.id) {
        if (!cancelled) setSprints([]);
        return;
      }
      try {
        const rows = await listApiProjectSprints(workspace.id, project.id);
        if (!cancelled) setSprints(rows);
      } catch {
        if (!cancelled) setSprints([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspace?.id, project.id]);

  const milestoneProgressRef = useRef<Record<string, number>>({});
  useEffect(() => {
    let becameComplete = false;
    for (const m of projectMilestones) {
      const prev = milestoneProgressRef.current[m.id] ?? 0;
      if (m.progress >= 100 && prev < 100) becameComplete = true;
      milestoneProgressRef.current[m.id] = m.progress;
    }
    if (becameComplete) void reloadSprints();
  }, [projectMilestones, reloadSprints]);

  async function refreshWorkspace() {
    try {
      await reloadWorkspaceData();
    } catch {
      if (workspaceId) setWorkspaceId(workspaceId);
    }
  }

  async function onGenerateMilestones() {
    if (!isApiDataSource() || !workspace?.id) {
      toast.message("AI actions require API mode");
      return;
    }
    setBusy("milestones");
    try {
      const status = await fetchAiStatus();
      if (status.milestoneGeneration !== "available") {
        toast.error("AI unavailable", {
          description: "Configure OPENAI_API_KEY on the API server.",
        });
        return;
      }
      const result = await generateApiMilestones(workspace.id, project.id, {
        scopeText: project.scopeText,
      });
      await refreshWorkspace();
      await reloadSprints();
      toast.success(
        `${result.milestones?.length ?? result.suggestions.length} milestone(s) suggested`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Generate failed");
    } finally {
      setBusy(null);
    }
  }

  async function onGenerateTasks() {
    if (!isApiDataSource() || !workspace?.id) {
      toast.message("AI actions require API mode");
      return;
    }
    if (
      !window.confirm(
        "Generate AI tasks for milestones missing tasks, then link sprints?"
      )
    ) {
      return;
    }
    setBusy("tasks");
    try {
      const status = await fetchAiStatus();
      if (
        status.taskGeneration !== "available" &&
        status.milestoneGeneration !== "available"
      ) {
        toast.error("AI unavailable");
        return;
      }
      const result = await generateApiAllProjectTasks(workspace.id, project.id, {
        mode: "skip_if_present",
      });
      try {
        await generateApiSprints(workspace.id, project.id, {
          mode: "append",
          persist: true,
        });
      } catch {
        /* sprints optional */
      }
      await refreshWorkspace();
      await reloadSprints();
      toast.success("Tasks generated", {
        description: `${result.generated} generated · ${result.skipped} skipped · ${result.failed} failed`,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Generate tasks failed");
    } finally {
      setBusy(null);
    }
  }

  async function onSuggestSprints(milestoneId?: string) {
    if (!isApiDataSource() || !workspace?.id) {
      toast.message("AI actions require API mode");
      return;
    }
    if (milestoneId) setSuggestBusyMilestoneId(milestoneId);
    else setBusy("sprints");
    try {
      const result = await generateApiSprints(workspace.id, project.id, {
        mode: "append",
        persist: true,
        milestoneId,
      });
      await refreshWorkspace();
      await reloadSprints();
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
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Suggest sprints failed");
    } finally {
      setBusy(null);
      setSuggestBusyMilestoneId(null);
    }
  }

  async function onApproveSprints() {
    if (!isApiDataSource() || !workspace?.id) return;
    setBusy("approve-sprints");
    try {
      const rows = await approveApiSprints(workspace.id, project.id);
      setSprints(rows);
      toast.success("Suggested sprints approved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Approve failed");
    } finally {
      setBusy(null);
    }
  }

  async function onApprovePlan() {
    if (!isApiDataSource() || !workspace?.id) {
      toast.message("Approve plan requires API mode");
      return;
    }
    setBusy("approve-plan");
    try {
      const result = await approveApiProductionPlan(workspace.id, project.id);
      toast.success(
        `Production plan approved (v${result.project.productionPlanVersion ?? "?"})`
      );
      try {
        await generateApiSprints(workspace.id, project.id, {
          mode: "append",
          persist: true,
        });
      } catch {
        /* optional */
      }
      await refreshWorkspace();
      await reloadSprints();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Approve plan failed");
    } finally {
      setBusy(null);
    }
  }

  async function onAssignTask(
    taskId: string,
    assignee: { id: string; name: string } | null
  ) {
    setAssignBusyId(taskId);
    try {
      if (isApiDataSource() && workspaceId) {
        if (assignee) {
          const remote = await assignApiTask(workspaceId, taskId, {
            assigneeProfileId: assignee.id,
          });
          updateTask(
            taskId,
            {
              assigneeId: remote.assigneeId || assignee.id,
              assigneeName: remote.assigneeName || assignee.name,
            },
            { remote: false }
          );
          toast.success(`Assigned to ${assignee.name}`);
        } else {
          const remote = await unassignApiTask(workspaceId, taskId);
          updateTask(
            taskId,
            {
              assigneeId: remote.assigneeId || "",
              assigneeName: remote.assigneeName || "",
            },
            { remote: false }
          );
          toast.success("Unassigned");
        }
        refreshWorkspace();
      } else {
        updateTask(taskId, {
          assigneeId: assignee?.id ?? "",
          assigneeName: assignee?.name ?? "",
        });
        toast.success(assignee ? `Assigned to ${assignee.name}` : "Unassigned");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Assign failed");
    } finally {
      setAssignBusyId(null);
    }
  }

  async function onAssignSprintTasks(
    sprintId: string,
    assignee: { id: string; name: string } | null
  ) {
    const sprintTasks = tasks.filter(
      (t) => t.sprintId === sprintId && !t.parentId
    );
    if (sprintTasks.length === 0) {
      toast.message("No tasks in this sprint");
      return;
    }
    setAssignBusyId(`sprint-${sprintId}`);
    try {
      for (const task of sprintTasks) {
        if (isApiDataSource() && workspaceId) {
          if (assignee) {
            const remote = await assignApiTask(workspaceId, task.id, {
              assigneeProfileId: assignee.id,
            });
            updateTask(
              task.id,
              {
                assigneeId: remote.assigneeId || assignee.id,
                assigneeName: remote.assigneeName || assignee.name,
              },
              { remote: false }
            );
          } else {
            const remote = await unassignApiTask(workspaceId, task.id);
            updateTask(
              task.id,
              {
                assigneeId: remote.assigneeId || "",
                assigneeName: remote.assigneeName || "",
              },
              { remote: false }
            );
          }
        } else {
          updateTask(task.id, {
            assigneeId: assignee?.id ?? "",
            assigneeName: assignee?.name ?? "",
          });
        }
      }
      refreshWorkspace();
      toast.success(
        assignee
          ? `Assigned ${sprintTasks.length} task(s) to ${assignee.name}`
          : `Unassigned ${sprintTasks.length} task(s)`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Assign failed");
    } finally {
      setAssignBusyId(null);
    }
  }

  const suggestedSprintCount = sprints.filter(
    (s) => s.planStatus === "suggested"
  ).length;
  const planNeedsApprove = project.productionPlanStatus !== "approved";
  const actionBusy = busy != null;

  return (
    <SectionCard
      title="Timeline"
      description="Milestone → Sprint → Task. Assign people and run AI from here."
      bodyClassName="p-4"
      action={
        interactive ? (
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <Button
              size="sm"
              variant="outline"
              disabled={actionBusy}
              onClick={() => void onGenerateMilestones()}
            >
              {busy === "milestones" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Sparkles className="size-3.5" />
              )}
              Milestones
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={actionBusy}
              onClick={() => void onGenerateTasks()}
            >
              {busy === "tasks" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Sparkles className="size-3.5" />
              )}
              Tasks
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={actionBusy || projectMilestones.length === 0}
              onClick={() => void onSuggestSprints()}
            >
              {busy === "sprints" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Sparkles className="size-3.5" />
              )}
              Sprints
            </Button>
            {suggestedSprintCount > 0 ? (
              <Button
                size="sm"
                disabled={actionBusy}
                onClick={() => void onApproveSprints()}
              >
                {busy === "approve-sprints" ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : null}
                Approve sprints ({suggestedSprintCount})
              </Button>
            ) : null}
            {planNeedsApprove ? (
              <Button
                size="sm"
                disabled={actionBusy}
                onClick={() => void onApprovePlan()}
              >
                {busy === "approve-plan" ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : null}
                Approve plan
              </Button>
            ) : null}
          </div>
        ) : undefined
      }
    >
      {interactive ? (
        <AdminOverrideBanner
          projectId={project.id}
          className="mb-3"
          onAuthorized={() => {
            void reloadSprints();
            void reloadWorkspaceData();
          }}
        />
      ) : null}
      <WorkspaceGantt
        projects={[project]}
        tasks={tasks}
        milestones={projectMilestones}
        sprints={sprints}
        interactive={interactive}
        singleProject
        assignees={assignees}
        assignBusyId={assignBusyId}
        suggestBusyMilestoneId={suggestBusyMilestoneId}
        onAssignTask={interactive ? onAssignTask : undefined}
        onAssignSprintTasks={interactive ? onAssignSprintTasks : undefined}
        onSuggestSprints={
          interactive ? (id) => void onSuggestSprints(id) : undefined
        }
        onUpdateSprintDates={
          interactive
            ? async (sprintId, patch) => {
                if (!workspace?.id) return;
                const remote = await patchApiSprint(
                  workspace.id,
                  sprintId,
                  patch
                );
                setSprints((prev) =>
                  prev.map((s) => (s.id === sprintId ? { ...s, ...remote } : s))
                );
              }
            : undefined
        }
        onOpenTask={onOpenTask}
        onOpenMilestone={onOpenMilestone}
      />
    </SectionCard>
  );
}
