"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  patchApiSprint,
  patchApiTask,
  type Sprint,
} from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import { formatShortDate } from "@/lib/format";
import type { Milestone, Project, Task } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/lib/workspace-store";

/** Excel-style Gantt: remaining = purple, completed = muted gray. */
const GANTT_BAR_REMAINING = "#7B4B9A";
const GANTT_BAR_COMPLETE = "#A3A3A3";
const GANTT_BAR_MILESTONE_REMAINING = "#5B6B8A";
const GANTT_BAR_MILESTONE_COMPLETE = "#A3A3A3";

export type GanttAssignee = { id: string; name: string };
import {
  PX_PER_DAY,
  addDays,
  buildTicks,
  clampRange,
  computeRange,
  dateToX,
  diffDays,
  maxIso,
  minIso,
  toIsoDay,
  type GanttZoom,
} from "@/components/gantt/gantt-scale";

const LEFT_W_COMPACT = 280;
const COL_TASK = 220;
const COL_ASSIGNED = 128;
const COL_PROGRESS = 72;
const COL_START = 78;
const COL_END = 78;
const LEFT_W_SCHEDULE =
  COL_TASK + COL_ASSIGNED + COL_PROGRESS + COL_START + COL_END;
const ROW_H = 40;
const SPRINT_ROW_H = 44;
const HEADER_H = 36;
const BAR_H = 22;

function progressFromStatus(status: Task["status"]): number {
  switch (status) {
    case "done":
      return 100;
    case "review":
      return 80;
    case "in_progress":
      return 45;
    case "blocked":
      return 20;
    default:
      return 0;
  }
}

function taskProgressPercent(task: Task): number {
  if (typeof task.progress === "number" && Number.isFinite(task.progress)) {
    return Math.min(100, Math.max(0, Math.round(task.progress)));
  }
  return progressFromStatus(task.status);
}

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

const SPRINT_PILL_COLORS = [
  "bg-sky-500/90 text-white",
  "bg-indigo-500/90 text-white",
  "bg-cyan-600/90 text-white",
  "bg-blue-600/90 text-white",
];

type Row =
  | {
      kind: "sprints";
      key: string;
      projectId: string;
    }
  | {
      kind: "project";
      key: string;
      projectId: string;
      title: string;
    }
  | {
      kind: "milestone";
      key: string;
      projectId: string;
      milestoneId: string;
      title: string;
      dueDate: string;
      status: string;
      progress: number;
      startDate: string | null;
      endDate: string | null;
      hasChildren: boolean;
    }
  | {
      kind: "sprint-group";
      key: string;
      projectId: string;
      sprintId: string | null;
      collapseKey: string;
      title: string;
      startDate: string | null;
      endDate: string | null;
      taskCount: number;
      colorIndex: number;
      depth: number;
    }
  | {
      kind: "task";
      key: string;
      projectId: string;
      task: Task;
      depth: number;
      hasChildren: boolean;
      sprintId: string | null;
    }
  | {
      kind: "hint";
      key: string;
      depth: number;
      text: string;
    };

export interface WorkspaceGanttProps {
  projects: Project[];
  tasks: Task[];
  milestones: Milestone[];
  sprints?: Sprint[];
  interactive?: boolean;
  /** When set, hide project group headers (single-project view). */
  singleProject?: boolean;
  className?: string;
  assignees?: GanttAssignee[];
  assignBusyId?: string | null;
  suggestBusyMilestoneId?: string | null;
  onAssignTask?: (
    taskId: string,
    assignee: GanttAssignee | null
  ) => void | Promise<void>;
  onAssignSprintTasks?: (
    sprintId: string,
    assignee: GanttAssignee | null
  ) => void | Promise<void>;
  onSuggestSprints?: (milestoneId: string) => void | Promise<void>;
  onUpdateSprintDates?: (
    sprintId: string,
    patch: { startDate: string | null; endDate: string | null }
  ) => void | Promise<void>;
  onOpenTask?: (taskId: string) => void;
  onOpenMilestone?: (milestoneId: string) => void;
}

type DragMode = "move" | "resize-start" | "resize-end";

interface DragState {
  taskId: string;
  mode: DragMode;
  originX: number;
  startDate: string;
  dueDate: string;
  liveStart: string;
  liveDue: string;
  armed: boolean;
}

function sprintColor(index: number) {
  return SPRINT_PILL_COLORS[index % SPRINT_PILL_COLORS.length];
}

export function WorkspaceGantt({
  projects,
  tasks,
  milestones,
  sprints = [],
  interactive = false,
  singleProject = false,
  className,
  assignees = [],
  assignBusyId = null,
  suggestBusyMilestoneId = null,
  onAssignTask,
  onAssignSprintTasks,
  onSuggestSprints,
  onUpdateSprintDates,
  onOpenTask,
  onOpenMilestone,
}: WorkspaceGanttProps) {
  const { updateTask, updateMilestone, workspaceId } = useWorkspaceStore();
  const canAssign = Boolean(interactive && onAssignTask);
  const canAssignSprint = Boolean(interactive && onAssignSprintTasks);
  const [zoom, setZoom] = useState<GanttZoom>("week");
  const [collapsedProjects, setCollapsedProjects] = useState<Set<string>>(
    () => new Set()
  );
  const [collapsedMilestones, setCollapsedMilestones] = useState<Set<string>>(
    () => new Set()
  );
  const [collapsedSprintGroups, setCollapsedSprintGroups] = useState<
    Set<string>
  >(() => new Set());
  const [expandedTasks, setExpandedTasks] = useState<Set<string>>(
    () => new Set()
  );
  const [activeSprintId, setActiveSprintId] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [milestoneProgressDraft, setMilestoneProgressDraft] = useState<
    Record<string, number>
  >({});
  const dragRef = useRef<DragState | null>(null);

  const pxPerDay = PX_PER_DAY[zoom];
  const apiMode = isApiDataSource();
  const scheduleLayout = singleProject;
  const leftWidth = scheduleLayout ? LEFT_W_SCHEDULE : LEFT_W_COMPACT;

  const taskById = useMemo(() => {
    const map = new Map<string, Task>();
    for (const t of tasks) map.set(t.id, t);
    return map;
  }, [tasks]);

  const sprintById = useMemo(() => {
    const map = new Map<string, Sprint>();
    for (const s of sprints) map.set(s.id, s);
    return map;
  }, [sprints]);

  const childrenByParent = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of tasks) {
      if (!t.parentId) continue;
      const list = map.get(t.parentId) ?? [];
      list.push(t);
      map.set(t.parentId, list);
    }
    for (const list of map.values()) {
      list.sort(
        (a, b) => a.startDate.localeCompare(b.startDate) || a.order - b.order
      );
    }
    return map;
  }, [tasks]);

  const projectSprints = useMemo(() => {
    const byProject = new Map<string, Sprint[]>();
    for (const s of sprints) {
      if (!s.startDate || !s.endDate) continue;
      const list = byProject.get(s.projectId) ?? [];
      list.push(s);
      byProject.set(s.projectId, list);
    }
    for (const list of byProject.values()) {
      list.sort(
        (a, b) =>
          (a.startDate || "").localeCompare(b.startDate || "") ||
          a.sprintNumber - b.sprintNumber
      );
    }
    return byProject;
  }, [sprints]);

  const sprintColorIndex = useMemo(() => {
    const map = new Map<string, number>();
    const ordered = [...sprints].sort(
      (a, b) =>
        (a.startDate || "").localeCompare(b.startDate || "") ||
        a.sprintNumber - b.sprintNumber
    );
    ordered.forEach((s, i) => map.set(s.id, i));
    return map;
  }, [sprints]);

  const rows = useMemo(() => {
    const out: Row[] = [];

    const pushTaskTree = (
      projectId: string,
      parent: Task,
      depth: number,
      sprintId: string | null
    ) => {
      const kids = childrenByParent.get(parent.id) ?? [];
      out.push({
        kind: "task",
        key: `t-${parent.id}`,
        projectId,
        task: parent,
        depth,
        hasChildren: kids.length > 0,
        sprintId,
      });
      if (expandedTasks.has(parent.id)) {
        for (const child of kids) {
          out.push({
            kind: "task",
            key: `t-${child.id}`,
            projectId,
            task: child,
            depth: depth + 1,
            hasChildren: false,
            sprintId: child.sprintId ?? sprintId,
          });
        }
      }
    };

    const pushSprintGroups = (
      projectId: string,
      scopeKey: string,
      parentTasks: Task[],
      scopeSprints: Sprint[],
      depth: number
    ) => {
      const used = new Set<string>();
      const groups: Array<{
        sprint: Sprint | null;
        tasks: Task[];
        collapseKey: string;
      }> = [];

      for (const sp of scopeSprints) {
        const spTasks = parentTasks.filter((t) => t.sprintId === sp.id);
        for (const t of spTasks) used.add(t.id);
        groups.push({
          sprint: sp,
          tasks: spTasks,
          collapseKey: `sg-${scopeKey}-${sp.id}`,
        });
      }

      const unassigned = parentTasks.filter((t) => !used.has(t.id));
      if (unassigned.length > 0 || scopeSprints.length === 0) {
        if (unassigned.length > 0) {
          groups.push({
            sprint: null,
            tasks: unassigned,
            collapseKey: `sg-${scopeKey}-none`,
          });
        }
      }

      for (const group of groups) {
        const sp = group.sprint;
        const datePool = group.tasks.flatMap((t) => {
          const kids = childrenByParent.get(t.id) ?? [];
          return [t, ...kids].flatMap((x) =>
            [x.startDate, x.dueDate].filter(Boolean)
          );
        });
        if (sp?.startDate) datePool.push(sp.startDate);
        if (sp?.endDate) datePool.push(sp.endDate);

        out.push({
          kind: "sprint-group",
          key: group.collapseKey,
          projectId,
          sprintId: sp?.id ?? null,
          collapseKey: group.collapseKey,
          title: sp?.name ?? "No sprint",
          startDate: sp?.startDate ?? minIso(datePool),
          endDate: sp?.endDate ?? maxIso(datePool),
          taskCount: group.tasks.length,
          colorIndex: sp ? sprintColorIndex.get(sp.id) ?? 0 : -1,
          depth,
        });

        if (collapsedSprintGroups.has(group.collapseKey)) continue;
        if (group.tasks.length === 0) {
          out.push({
            kind: "hint",
            key: `hint-${group.collapseKey}`,
            depth: depth + 1,
            text: sp
              ? "No tasks in this sprint — generate tasks or assign from another sprint"
              : "No unassigned tasks",
          });
          continue;
        }
        for (const parent of group.tasks) {
          pushTaskTree(projectId, parent, depth + 1, sp?.id ?? null);
        }
      }
    };

    const sortedProjects = [...projects]
      .filter((p) => !p.archived)
      .sort((a, b) => a.name.localeCompare(b.name));

    for (const project of sortedProjects) {
      if (!singleProject) {
        out.push({
          kind: "project",
          key: `p-${project.id}`,
          projectId: project.id,
          title: project.name,
        });
      }
      if (!singleProject && collapsedProjects.has(project.id)) continue;

      const projectMilestones = milestones
        .filter((m) => m.projectId === project.id)
        .sort(
          (a, b) =>
            (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
            a.dueDate.localeCompare(b.dueDate)
        );

      const assigned = new Set<string>();
      const allProjectSprints = [...sprints]
        .filter((s) => s.projectId === project.id)
        .sort(
          (a, b) =>
            (a.startDate || "").localeCompare(b.startDate || "") ||
            a.sprintNumber - b.sprintNumber
        );

      for (const m of projectMilestones) {
        const milestoneTasks = tasks
          .filter(
            (t) =>
              t.projectId === project.id &&
              t.milestoneId === m.id &&
              !t.parentId
          )
          .sort(
            (a, b) =>
              a.startDate.localeCompare(b.startDate) || a.order - b.order
          );
        for (const t of milestoneTasks) assigned.add(t.id);

        const datePool = milestoneTasks.flatMap((t) => {
          const kids = childrenByParent.get(t.id) ?? [];
          return [t, ...kids].flatMap((x) =>
            [x.startDate, x.dueDate].filter(Boolean)
          );
        });
        if (m.dueDate) datePool.push(m.dueDate);
        const startDate = minIso(datePool);
        const endDate = maxIso(datePool);

        const milestoneSprints = allProjectSprints.filter(
          (s) => s.milestoneId === m.id
        );
        const hasGroups =
          milestoneTasks.length > 0 || milestoneSprints.length > 0;

        const open = !collapsedMilestones.has(m.id);
        out.push({
          kind: "milestone",
          key: `m-${m.id}`,
          projectId: project.id,
          milestoneId: m.id,
          title: m.title,
          dueDate: m.dueDate,
          status: m.status,
          progress: m.progress ?? 0,
          startDate: m.startDate || startDate,
          endDate: m.dueDate || endDate,
          hasChildren: hasGroups,
        });

        if (!open) continue;

        pushSprintGroups(
          project.id,
          m.id,
          milestoneTasks,
          milestoneSprints,
          1
        );
      }

      const orphans = tasks
        .filter(
          (t) =>
            t.projectId === project.id &&
            !t.parentId &&
            !assigned.has(t.id)
        )
        .sort(
          (a, b) =>
            a.startDate.localeCompare(b.startDate) || a.order - b.order
        );

      if (orphans.length > 0) {
        const orphanSprintIds = new Set(
          orphans.map((t) => t.sprintId).filter(Boolean) as string[]
        );
        const orphanSprints = allProjectSprints.filter((s) =>
          orphanSprintIds.has(s.id)
        );
        pushSprintGroups(
          project.id,
          `orphan-${project.id}`,
          orphans,
          orphanSprints,
          0
        );
      }
    }
    return out;
  }, [
    projects,
    tasks,
    milestones,
    sprints,
    projectSprints,
    sprintColorIndex,
    collapsedProjects,
    collapsedMilestones,
    collapsedSprintGroups,
    expandedTasks,
    childrenByParent,
    singleProject,
  ]);

  const displayTask = useCallback(
    (task: Task): Task => {
      // Always prefer the latest store copy so Progress/date cell edits
      // immediately refresh the right-hand bars (row embeds can go stale).
      const live = taskById.get(task.id) ?? task;
      if (drag?.taskId === live.id) {
        return {
          ...live,
          startDate: drag.liveStart,
          dueDate: drag.liveDue,
        };
      }
      return live;
    },
    [drag, taskById]
  );

  const { rangeStart, rangeEnd, chartWidth } = useMemo(() => {
    const dates: string[] = [];
    for (const p of projects) {
      if (p.startDate) dates.push(p.startDate);
      if (p.dueDate) dates.push(p.dueDate);
    }
    for (const t of tasks) {
      if (t.startDate) dates.push(t.startDate);
      if (t.dueDate) dates.push(t.dueDate);
    }
    for (const m of milestones) {
      if (m.startDate) dates.push(m.startDate);
      if (m.dueDate) dates.push(m.dueDate);
    }
    for (const s of sprints) {
      if (s.startDate) dates.push(s.startDate);
      if (s.endDate) dates.push(s.endDate);
    }
    if (drag) {
      dates.push(drag.liveStart, drag.liveDue);
    }
    const range = computeRange(
      dates,
      zoom === "day" ? 3 : zoom === "week" ? 7 : 14
    );
    const width = Math.max(
      640,
      (diffDays(range.start, range.end) + 1) * pxPerDay
    );
    return { rangeStart: range.start, rangeEnd: range.end, chartWidth: width };
  }, [projects, tasks, milestones, sprints, zoom, pxPerDay, drag]);

  const ticks = useMemo(
    () => buildTicks(rangeStart, rangeEnd, zoom, pxPerDay),
    [rangeStart, rangeEnd, zoom, pxPerDay]
  );

  const todayX = useMemo(() => {
    const today = toIsoDay(new Date());
    if (today < rangeStart || today > rangeEnd) return null;
    return dateToX(today, rangeStart, pxPerDay);
  }, [rangeStart, rangeEnd, pxPerDay]);

  const rowHeights = useMemo(
    () => rows.map((row) => (row.kind === "sprints" ? SPRINT_ROW_H : ROW_H)),
    [rows]
  );

  const rowTops = useMemo(() => {
    const tops: number[] = [];
    let y = 0;
    for (const h of rowHeights) {
      tops.push(y);
      y += h;
    }
    return tops;
  }, [rowHeights]);

  const chartHeight = useMemo(
    () => Math.max(
      rowHeights.reduce((a, b) => a + b, 0),
      80
    ),
    [rowHeights]
  );

  const rowIndexByTaskId = useMemo(() => {
    const map = new Map<string, number>();
    rows.forEach((row, i) => {
      if (row.kind === "task") map.set(row.task.id, i);
    });
    return map;
  }, [rows]);

  const depEdges = useMemo(() => {
    const edges: {
      fromId: string;
      toId: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
    }[] = [];
    for (const row of rows) {
      if (row.kind !== "task") continue;
      const task = displayTask(row.task);
      for (const depId of task.dependsOn ?? []) {
        const dep = taskById.get(depId);
        if (!dep || dep.projectId !== task.projectId) continue;
        const fromIdx = rowIndexByTaskId.get(depId);
        const toIdx = rowIndexByTaskId.get(task.id);
        if (fromIdx == null || toIdx == null) continue;
        const from = displayTask(dep);
        const fromLeft = dateToX(from.startDate, rangeStart, pxPerDay);
        const fromWidth = Math.max(
          pxPerDay,
          (diffDays(from.startDate, from.dueDate) + 1) * pxPerDay
        );
        const toLeft = dateToX(task.startDate, rangeStart, pxPerDay);
        edges.push({
          fromId: depId,
          toId: task.id,
          x1: fromLeft + fromWidth,
          y1: rowTops[fromIdx] + rowHeights[fromIdx] / 2,
          x2: toLeft,
          y2: rowTops[toIdx] + rowHeights[toIdx] / 2,
        });
      }
    }
    return edges;
  }, [
    rows,
    taskById,
    rowIndexByTaskId,
    rangeStart,
    pxPerDay,
    displayTask,
    rowTops,
    rowHeights,
  ]);

  const persistDates = useCallback(
    async (
      taskId: string,
      next: { startDate: string; dueDate: string },
      prev: { startDate: string; dueDate: string }
    ) => {
      if (next.startDate === prev.startDate && next.dueDate === prev.dueDate) {
        return;
      }
      setSavingId(taskId);
      updateTask(taskId, next, { remote: false });
      try {
        if (apiMode) {
          if (!workspaceId) throw new Error("No workspace selected");
          await patchApiTask(workspaceId, taskId, next);
        }
      } catch (err) {
        updateTask(taskId, prev, { remote: false });
        const message =
          err instanceof Error ? err.message : "Failed to save schedule";
        toast.error("Could not update task dates", { description: message });
      } finally {
        setSavingId(null);
      }
    },
    [apiMode, updateTask, workspaceId]
  );

  const persistProgress = useCallback(
    async (taskId: string, next: number, prev: number | null | undefined) => {
      const clamped = Math.min(100, Math.max(0, Math.round(next)));
      const prevClamped =
        prev != null && Number.isFinite(prev)
          ? Math.min(100, Math.max(0, Math.round(prev)))
          : null;
      if (prevClamped != null && clamped === prevClamped) return;
      setSavingId(taskId);
      updateTask(taskId, { progress: clamped }, { remote: false });
      try {
        if (apiMode) {
          if (!workspaceId) throw new Error("No workspace selected");
          await patchApiTask(workspaceId, taskId, { progress: clamped });
        }
      } catch (err) {
        updateTask(taskId, { progress: prev ?? null }, { remote: false });
        const message =
          err instanceof Error ? err.message : "Failed to save progress";
        toast.error("Could not update progress", { description: message });
      } finally {
        setSavingId(null);
      }
    },
    [apiMode, updateTask, workspaceId]
  );

  const commitTaskDates = useCallback(
    (task: Task, nextStart: string, nextDue: string) => {
      let start = nextStart || task.startDate || "";
      let due = nextDue || task.dueDate || "";
      // Allow setting one side first — mirror the other day so bars appear.
      if (start && !due) due = start;
      if (due && !start) start = due;
      if (!start || !due) {
        toast.error("Start and end dates are required");
        return;
      }
      const clamped = clampRange(start, due);
      void persistDates(
        task.id,
        { startDate: clamped.start, dueDate: clamped.end },
        { startDate: task.startDate, dueDate: task.dueDate }
      );
    },
    [persistDates]
  );

  const commitMilestoneDates = useCallback(
    (
      milestoneId: string,
      nextStart: string,
      nextDue: string,
      prev: { startDate: string | null; dueDate: string | null }
    ) => {
      let start = nextStart || prev.startDate || "";
      let due = nextDue || prev.dueDate || "";
      if (start && !due) due = start;
      if (due && !start) start = due;
      if (!start || !due) {
        toast.error("Milestone start and deadline are required");
        return;
      }
      const clamped = clampRange(start, due);
      updateMilestone(milestoneId, {
        startDate: clamped.start,
        dueDate: clamped.end,
      });
    },
    [updateMilestone]
  );

  const persistMilestoneProgress = useCallback(
    (milestoneId: string, next: number, prev: number) => {
      const clamped = Math.min(100, Math.max(0, Math.round(next)));
      setMilestoneProgressDraft((d) => {
        if (!(milestoneId in d)) return d;
        const { [milestoneId]: _, ...rest } = d;
        return rest;
      });
      if (clamped === Math.min(100, Math.max(0, Math.round(prev)))) return;
      updateMilestone(milestoneId, { progress: clamped });
    },
    [updateMilestone]
  );

  const commitSprintDates = useCallback(
    async (
      sprintId: string,
      nextStart: string,
      nextDue: string,
      prev: { startDate: string | null; endDate: string | null }
    ) => {
      let start = nextStart || prev.startDate || "";
      let due = nextDue || prev.endDate || "";
      if (start && !due) due = start;
      if (due && !start) start = due;
      if (!start || !due) {
        toast.error("Sprint start and end dates are required");
        return;
      }
      const clamped = clampRange(start, due);
      setSavingId(sprintId);
      try {
        if (onUpdateSprintDates) {
          await onUpdateSprintDates(sprintId, {
            startDate: clamped.start,
            endDate: clamped.end,
          });
        } else if (apiMode) {
          if (!workspaceId) throw new Error("No workspace selected");
          await patchApiSprint(workspaceId, sprintId, {
            startDate: clamped.start,
            endDate: clamped.end,
          });
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Failed to save sprint dates";
        toast.error("Could not update sprint dates", { description: message });
      } finally {
        setSavingId(null);
      }
    },
    [apiMode, onUpdateSprintDates, workspaceId]
  );

  const applyDragDelta = useCallback(
    (state: DragState, clientX: number): DragState => {
      const dx = clientX - state.originX;
      const dayDelta = Math.round(dx / pxPerDay);
      if (state.mode === "move") {
        const duration = diffDays(state.startDate, state.dueDate);
        const liveStart = addDays(state.startDate, dayDelta);
        const liveDue = addDays(liveStart, duration);
        return { ...state, liveStart, liveDue, armed: true };
      }
      if (state.mode === "resize-start") {
        let liveStart = addDays(state.startDate, dayDelta);
        if (liveStart >= state.dueDate) {
          liveStart = addDays(state.dueDate, -1);
        }
        return { ...state, liveStart, liveDue: state.dueDate, armed: true };
      }
      let liveDue = addDays(state.dueDate, dayDelta);
      if (liveDue <= state.startDate) {
        liveDue = addDays(state.startDate, 1);
      }
      return { ...state, liveStart: state.startDate, liveDue, armed: true };
    },
    [pxPerDay]
  );

  const endDrag = useCallback(async () => {
    const current = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!current?.armed) return;
    const clamped = clampRange(current.liveStart, current.liveDue);
    await persistDates(
      current.taskId,
      { startDate: clamped.start, dueDate: clamped.end },
      { startDate: current.startDate, dueDate: current.dueDate }
    );
  }, [persistDates]);

  useEffect(() => {
    if (!drag) return;
    const onMove = (e: PointerEvent) => {
      const current = dragRef.current;
      if (!current) return;
      if (
        !current.armed &&
        Math.abs(e.clientX - current.originX) < 4 &&
        current.mode === "move"
      ) {
        return;
      }
      const next = applyDragDelta(current, e.clientX);
      dragRef.current = next;
      setDrag(next);
    };
    const onUp = () => {
      void endDrag();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [drag, applyDragDelta, endDrag]);

  const startDrag = useCallback(
    (e: React.PointerEvent, task: Task, mode: DragMode) => {
      if (!interactive || savingId) return;
      e.preventDefault();
      e.stopPropagation();
      const state: DragState = {
        taskId: task.id,
        mode,
        originX: e.clientX,
        startDate: task.startDate,
        dueDate: task.dueDate,
        liveStart: task.startDate,
        liveDue: task.dueDate,
        armed: mode !== "move",
      };
      dragRef.current = state;
      setDrag(state);
    },
    [interactive, savingId]
  );

  function toggleProject(projectId: string) {
    setCollapsedProjects((prev) => {
      const next = new Set(prev);
      if (next.has(projectId)) next.delete(projectId);
      else next.add(projectId);
      return next;
    });
  }

  function toggleMilestone(milestoneId: string) {
    setCollapsedMilestones((prev) => {
      const next = new Set(prev);
      if (next.has(milestoneId)) next.delete(milestoneId);
      else next.add(milestoneId);
      return next;
    });
  }

  function toggleSprintGroup(collapseKey: string) {
    setCollapsedSprintGroups((prev) => {
      const next = new Set(prev);
      if (next.has(collapseKey)) next.delete(collapseKey);
      else next.add(collapseKey);
      return next;
    });
  }

  function toggleTask(taskId: string) {
    setExpandedTasks((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  }

  function barGeometry(startDate: string, dueDate: string) {
    const left = dateToX(startDate, rangeStart, pxPerDay);
    const width = Math.max(
      pxPerDay,
      (diffDays(startDate, dueDate) + 1) * pxPerDay
    );
    return { left, width };
  }

  const datedSprintList = useMemo(
    () =>
      sprints
        .filter((s) => s.startDate && s.endDate)
        .sort(
          (a, b) =>
            (a.startDate || "").localeCompare(b.startDate || "") ||
            a.sprintNumber - b.sprintNumber
        ),
    [sprints]
  );

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Zoom</span>
        {(["day", "week", "month"] as const).map((z) => (
          <Button
            key={z}
            size="sm"
            variant={zoom === z ? "secondary" : "outline"}
            onClick={() => setZoom(z)}
          >
            {z === "day" ? "Day" : z === "week" ? "Week" : "Month"}
          </Button>
        ))}
        {datedSprintList.length > 0 ? (
          <span className="text-xs text-muted-foreground">
            · {datedSprintList.length} sprint
            {datedSprintList.length === 1 ? "" : "s"}
          </span>
        ) : null}
        <span className="ml-auto text-xs text-muted-foreground tabular-nums">
          {formatShortDate(rangeStart)} – {formatShortDate(rangeEnd)}
          {interactive ? " · drag bars" : ""}
        </span>
      </div>

      <div className="overflow-auto rounded-xl border border-border bg-card">
        <div
          className="grid"
          style={{ gridTemplateColumns: `${leftWidth}px ${chartWidth}px` }}
        >
          {scheduleLayout ? (
            <div
              className="sticky left-0 z-20 grid border-b border-r border-border bg-muted/40 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
              style={{
                height: HEADER_H,
                gridTemplateColumns: `${COL_TASK}px ${COL_ASSIGNED}px ${COL_PROGRESS}px ${COL_START}px ${COL_END}px`,
              }}
            >
              <div className="flex items-center border-r border-border/70 px-2">
                Task
              </div>
              <div className="flex items-center border-r border-border/70 px-2">
                Assigned to
              </div>
              <div className="flex items-center justify-end border-r border-border/70 px-2">
                Progress
              </div>
              <div className="flex items-center justify-end border-r border-border/70 px-2">
                Start
              </div>
              <div className="flex items-center justify-end px-2">End</div>
            </div>
          ) : (
            <div
              className="sticky left-0 z-20 border-b border-r border-border bg-muted/40 px-3 text-xs font-medium text-muted-foreground"
              style={{ height: HEADER_H, lineHeight: `${HEADER_H}px` }}
            >
              Schedule
            </div>
          )}
          <div
            className="relative border-b border-border bg-muted/30"
            style={{ height: HEADER_H, width: chartWidth }}
          >
            {ticks.map((tick) => (
              <div
                key={tick.date}
                className={cn(
                  "absolute top-0 h-full border-l text-[10px]",
                  tick.major
                    ? "border-border text-muted-foreground"
                    : "border-border/40 text-muted-foreground/70"
                )}
                style={{ left: tick.x }}
              >
                <span className="ml-1 whitespace-nowrap leading-[36px]">
                  {tick.label}
                </span>
              </div>
            ))}
          </div>

          {/* Left labels */}
          <div className="sticky left-0 z-10 border-r border-border bg-card">
            {rows.map((row) => {
              if (row.kind === "sprints") {
                return (
                  <div
                    key={row.key}
                    className="flex items-center border-b border-border bg-sky-50/60 px-3"
                    style={{ height: SPRINT_ROW_H }}
                  >
                    <span className="text-xs font-semibold text-sky-800">
                      Sprints
                    </span>
                  </div>
                );
              }
              if (row.kind === "project") {
                const open = !collapsedProjects.has(row.projectId);
                return (
                  <button
                    key={row.key}
                    type="button"
                    className="flex w-full items-center gap-1.5 border-b border-border bg-muted/25 px-2 text-left hover:bg-muted/40"
                    style={{ height: ROW_H }}
                    onClick={() => toggleProject(row.projectId)}
                  >
                    {open ? (
                      <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                    )}
                    <span className="truncate text-xs font-semibold">
                      {row.title}
                    </span>
                  </button>
                );
              }
              if (row.kind === "milestone") {
                const open = !collapsedMilestones.has(row.milestoneId);
                const chevron = row.hasChildren ? (
                  open ? (
                    <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
                  ) : (
                    <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                  )
                ) : (
                  <span className="size-3.5" />
                );
                if (scheduleLayout) {
                  const sprintBusy =
                    suggestBusyMilestoneId === row.milestoneId;
                  return (
                    <div
                      key={row.key}
                      className="grid w-full border-b border-border border-l-4 border-l-amber-500 bg-amber-50/40"
                      style={{
                        height: ROW_H,
                        gridTemplateColumns: `${COL_TASK}px ${COL_ASSIGNED}px ${COL_PROGRESS}px ${COL_START}px ${COL_END}px`,
                      }}
                    >
                      <div className="flex min-w-0 items-center gap-1 border-r border-border/60 px-1.5">
                        <button
                          type="button"
                          className="flex min-w-0 flex-1 items-center gap-1 rounded px-0.5 text-left hover:bg-amber-100/70"
                          onClick={() => {
                            if (row.hasChildren)
                              toggleMilestone(row.milestoneId);
                            else onOpenMilestone?.(row.milestoneId);
                          }}
                          onDoubleClick={() =>
                            onOpenMilestone?.(row.milestoneId)
                          }
                          aria-expanded={open}
                        >
                          {chevron}
                          <span className="truncate text-xs font-semibold">
                            {row.title}
                          </span>
                        </button>
                        {onSuggestSprints ? (
                          <button
                            type="button"
                            className="shrink-0 rounded p-1 text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                            title="AI suggest sprints from this milestone"
                            disabled={sprintBusy}
                            onClick={(e) => {
                              e.stopPropagation();
                              void onSuggestSprints(row.milestoneId);
                            }}
                          >
                            {sprintBusy ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="size-3.5" />
                            )}
                          </button>
                        ) : null}
                      </div>
                      <div className="flex items-center border-r border-border/60 px-2 text-[10px] text-muted-foreground">
                        —
                      </div>
                      <div className="flex items-center justify-end border-r border-border/60 px-1">
                        {(() => {
                          const milestoneProgress =
                            milestoneProgressDraft[row.milestoneId] ??
                            Math.round(row.progress);
                          return interactive ? (
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step={1}
                              aria-label={`Progress for milestone ${row.title}`}
                              className="h-7 w-full rounded border border-transparent bg-transparent px-1 text-right text-xs tabular-nums outline-none hover:border-border focus:border-amber-400"
                              value={milestoneProgress}
                              disabled={savingId === row.milestoneId}
                              onFocus={(e) => {
                                e.currentTarget.dataset.prevProgress = String(
                                  Math.round(row.progress)
                                );
                              }}
                              onChange={(e) => {
                                const raw = Number(e.target.value);
                                if (!Number.isFinite(raw)) return;
                                const clamped = Math.min(
                                  100,
                                  Math.max(0, Math.round(raw))
                                );
                                setMilestoneProgressDraft((d) => ({
                                  ...d,
                                  [row.milestoneId]: clamped,
                                }));
                              }}
                              onBlur={(e) => {
                                const raw = Number(e.target.value);
                                if (!Number.isFinite(raw)) return;
                                const prevRaw =
                                  e.currentTarget.dataset.prevProgress;
                                const prev = Number(prevRaw);
                                persistMilestoneProgress(
                                  row.milestoneId,
                                  raw,
                                  Number.isFinite(prev) ? prev : row.progress
                                );
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  (e.target as HTMLInputElement).blur();
                                }
                              }}
                            />
                          ) : (
                            <span className="px-1 text-xs tabular-nums text-muted-foreground">
                              {milestoneProgress}%
                            </span>
                          );
                        })()}
                      </div>
                      <div className="flex items-center justify-end border-r border-border/60 px-1">
                        {interactive ? (
                          <input
                            type="date"
                            aria-label={`Start date for milestone ${row.title}`}
                            className="h-7 w-full min-w-0 rounded border border-transparent bg-transparent px-0.5 text-[10px] tabular-nums outline-none hover:border-border focus:border-amber-400"
                            value={toDateInputValue(row.startDate)}
                            disabled={savingId === row.milestoneId}
                            onChange={(e) => {
                              const value = e.target.value;
                              if (!value) return;
                              commitMilestoneDates(
                                row.milestoneId,
                                value,
                                row.endDate || row.dueDate || "",
                                {
                                  startDate: row.startDate,
                                  dueDate: row.endDate || row.dueDate,
                                }
                              );
                            }}
                          />
                        ) : (
                          <span className="px-1 text-[10px] tabular-nums text-muted-foreground">
                            {row.startDate
                              ? formatShortDate(row.startDate)
                              : "—"}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-end px-1">
                        {interactive ? (
                          <input
                            type="date"
                            aria-label={`Deadline for milestone ${row.title}`}
                            className="h-7 w-full min-w-0 rounded border border-transparent bg-transparent px-0.5 text-[10px] tabular-nums outline-none hover:border-border focus:border-amber-400"
                            value={toDateInputValue(
                              row.endDate || row.dueDate
                            )}
                            disabled={savingId === row.milestoneId}
                            onChange={(e) => {
                              const value = e.target.value;
                              if (!value) return;
                              commitMilestoneDates(
                                row.milestoneId,
                                row.startDate || "",
                                value,
                                {
                                  startDate: row.startDate,
                                  dueDate: row.endDate || row.dueDate,
                                }
                              );
                            }}
                          />
                        ) : (
                          <span className="px-1 text-[10px] tabular-nums text-muted-foreground">
                            {row.endDate || row.dueDate
                              ? formatShortDate(row.endDate || row.dueDate)
                              : "—"}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                }
                return (
                  <button
                    key={row.key}
                    type="button"
                    className="flex w-full items-center gap-1 border-b border-border border-l-4 border-l-amber-500 bg-muted/10 px-2 text-left hover:bg-muted/30"
                    style={{ height: ROW_H }}
                    onClick={() => {
                      if (row.hasChildren) toggleMilestone(row.milestoneId);
                      else onOpenMilestone?.(row.milestoneId);
                    }}
                    onDoubleClick={() => onOpenMilestone?.(row.milestoneId)}
                    aria-expanded={open}
                  >
                    {chevron}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold">
                        {row.title}
                      </p>
                      <p className="text-[10px] text-muted-foreground tabular-nums">
                        Milestone
                        {row.dueDate
                          ? ` · ${formatShortDate(row.dueDate)}`
                          : ""}
                      </p>
                    </div>
                  </button>
                );
              }
              if (row.kind === "sprint-group") {
                const open = !collapsedSprintGroups.has(row.collapseKey);
                const linked =
                  activeSprintId != null && row.sprintId === activeSprintId;
                if (scheduleLayout) {
                  return (
                    <div
                      key={row.key}
                      className={cn(
                        "grid border-b border-border bg-sky-50/50",
                        linked && "bg-sky-500/15"
                      )}
                      style={{
                        height: ROW_H,
                        gridTemplateColumns: `${COL_TASK}px ${COL_ASSIGNED}px ${COL_PROGRESS}px ${COL_START}px ${COL_END}px`,
                      }}
                    >
                      <div
                        className="flex min-w-0 items-center gap-1 border-r border-border/60 px-2"
                        style={{ paddingLeft: 8 + row.depth * 12 }}
                      >
                        <button
                          type="button"
                          className="rounded p-0.5 hover:bg-muted"
                          onClick={() => toggleSprintGroup(row.collapseKey)}
                          aria-label={
                            open ? "Collapse sprint" : "Expand sprint"
                          }
                        >
                          {open ? (
                            <ChevronDown className="size-3.5 text-sky-700" />
                          ) : (
                            <ChevronRight className="size-3.5 text-sky-700" />
                          )}
                        </button>
                        <button
                          type="button"
                          className="min-w-0 flex-1 truncate text-left text-xs font-semibold text-sky-900 hover:opacity-80"
                          onClick={() => {
                            if (row.sprintId) {
                              setActiveSprintId((prev) =>
                                prev === row.sprintId ? null : row.sprintId
                              );
                            }
                          }}
                        >
                          {row.title}
                          <span className="ml-1 font-normal text-muted-foreground">
                            · {row.taskCount}
                          </span>
                        </button>
                      </div>
                      <div className="flex items-center border-r border-border/60 px-1">
                        {canAssignSprint && row.sprintId ? (
                          <select
                            className="h-7 w-full truncate rounded border border-transparent bg-transparent px-1 text-[11px] text-sky-900 outline-none hover:border-border focus:border-sky-400"
                            aria-label={`Assign sprint ${row.title}`}
                            disabled={assignBusyId === `sprint-${row.sprintId}`}
                            defaultValue=""
                            onChange={(e) => {
                              const value = e.target.value;
                              e.target.value = "";
                              if (!row.sprintId) return;
                              if (value === "") return;
                              if (value === "__unassign__") {
                                void onAssignSprintTasks?.(row.sprintId, null);
                                return;
                              }
                              const person = assignees.find(
                                (a) => a.id === value
                              );
                              if (person) {
                                void onAssignSprintTasks?.(
                                  row.sprintId,
                                  person
                                );
                              }
                            }}
                          >
                            <option value="" disabled>
                              {assignBusyId === `sprint-${row.sprintId}`
                                ? "…"
                                : "Assign all"}
                            </option>
                            {assignees.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.name}
                              </option>
                            ))}
                            <option value="__unassign__">Unassign</option>
                          </select>
                        ) : (
                          <span className="px-1 text-[10px] text-muted-foreground">
                            {row.taskCount} task
                            {row.taskCount === 1 ? "" : "s"}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-end border-r border-border/60 px-2 text-xs text-muted-foreground">
                        —
                      </div>
                      <div className="flex items-center justify-end border-r border-border/60 px-1">
                        {interactive && row.sprintId ? (
                          <input
                            type="date"
                            aria-label={`Start date for sprint ${row.title}`}
                            className="h-7 w-full min-w-0 rounded border border-transparent bg-transparent px-0.5 text-[10px] tabular-nums outline-none hover:border-border focus:border-sky-400"
                            value={toDateInputValue(row.startDate)}
                            disabled={savingId === row.sprintId}
                            onChange={(e) => {
                              const value = e.target.value;
                              if (!value || !row.sprintId) return;
                              void commitSprintDates(
                                row.sprintId,
                                value,
                                row.endDate || "",
                                {
                                  startDate: row.startDate,
                                  endDate: row.endDate,
                                }
                              );
                            }}
                          />
                        ) : (
                          <span className="px-1 text-[10px] tabular-nums text-muted-foreground">
                            {row.startDate
                              ? formatShortDate(row.startDate)
                              : "—"}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-end px-1">
                        {interactive && row.sprintId ? (
                          <input
                            type="date"
                            aria-label={`End date for sprint ${row.title}`}
                            className="h-7 w-full min-w-0 rounded border border-transparent bg-transparent px-0.5 text-[10px] tabular-nums outline-none hover:border-border focus:border-sky-400"
                            value={toDateInputValue(row.endDate)}
                            disabled={savingId === row.sprintId}
                            onChange={(e) => {
                              const value = e.target.value;
                              if (!value || !row.sprintId) return;
                              void commitSprintDates(
                                row.sprintId,
                                row.startDate || "",
                                value,
                                {
                                  startDate: row.startDate,
                                  endDate: row.endDate,
                                }
                              );
                            }}
                          />
                        ) : (
                          <span className="px-1 text-[10px] tabular-nums text-muted-foreground">
                            {row.endDate
                              ? formatShortDate(row.endDate)
                              : "—"}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                }
                return (
                  <div
                    key={row.key}
                    className={cn(
                      "flex items-center gap-1 border-b border-border bg-sky-50/50 px-2",
                      linked && "bg-sky-500/15"
                    )}
                    style={{
                      height: ROW_H,
                      paddingLeft: 8 + row.depth * 14,
                    }}
                  >
                    <button
                      type="button"
                      className="rounded p-0.5 hover:bg-muted"
                      onClick={() => toggleSprintGroup(row.collapseKey)}
                      aria-label={open ? "Collapse sprint" : "Expand sprint"}
                    >
                      {open ? (
                        <ChevronDown className="size-3.5 text-sky-700" />
                      ) : (
                        <ChevronRight className="size-3.5 text-sky-700" />
                      )}
                    </button>
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left hover:opacity-80"
                      onClick={() => {
                        if (row.sprintId) {
                          setActiveSprintId((prev) =>
                            prev === row.sprintId ? null : row.sprintId
                          );
                        }
                      }}
                    >
                      <p className="truncate text-xs font-semibold text-sky-900">
                        {row.title}
                      </p>
                      <p className="text-[10px] text-muted-foreground tabular-nums">
                        {row.taskCount} task{row.taskCount === 1 ? "" : "s"}
                        {row.startDate && row.endDate
                          ? ` · ${formatShortDate(row.startDate)} → ${formatShortDate(row.endDate)}`
                          : ""}
                      </p>
                    </button>
                  </div>
                );
              }
              if (row.kind === "hint") {
                return (
                  <div
                    key={row.key}
                    className="flex items-center border-b border-border px-2 text-[11px] italic text-muted-foreground"
                    style={{
                      height: ROW_H,
                      paddingLeft: 8 + row.depth * 12,
                    }}
                  >
                    {row.text}
                  </div>
                );
              }
              const task = displayTask(row.task);
              const linked =
                activeSprintId != null && row.sprintId === activeSprintId;
              const progress = taskProgressPercent(task);
              if (scheduleLayout) {
                return (
                  <div
                    key={row.key}
                    className={cn(
                      "grid border-b border-border",
                      linked && "bg-sky-500/10"
                    )}
                    style={{
                      height: ROW_H,
                      gridTemplateColumns: `${COL_TASK}px ${COL_ASSIGNED}px ${COL_PROGRESS}px ${COL_START}px ${COL_END}px`,
                    }}
                  >
                    <div
                      className="flex min-w-0 items-center gap-1 border-r border-border/60 px-2"
                      style={{ paddingLeft: 8 + row.depth * 12 }}
                    >
                      {row.hasChildren ? (
                        <button
                          type="button"
                          className="rounded p-0.5 hover:bg-muted"
                          onClick={() => toggleTask(task.id)}
                          aria-label={
                            expandedTasks.has(task.id) ? "Collapse" : "Expand"
                          }
                        >
                          {expandedTasks.has(task.id) ? (
                            <ChevronDown className="size-3.5 text-muted-foreground" />
                          ) : (
                            <ChevronRight className="size-3.5 text-muted-foreground" />
                          )}
                        </button>
                      ) : (
                        <span className="size-3.5 shrink-0" />
                      )}
                      <button
                        type="button"
                        className="min-w-0 flex-1 truncate text-left text-xs font-medium hover:opacity-80"
                        onClick={() => onOpenTask?.(task.id)}
                      >
                        {task.title}
                      </button>
                    </div>
                    <div className="flex items-center border-r border-border/60 px-1">
                      {canAssign ? (
                        <select
                          className="h-7 w-full truncate rounded border border-transparent bg-transparent px-1 text-[11px] outline-none hover:border-border focus:border-sky-400"
                          aria-label={`Assign ${task.title}`}
                          value={task.assigneeId || ""}
                          disabled={assignBusyId === task.id}
                          onChange={(e) => {
                            const value = e.target.value;
                            if (!value) {
                              void onAssignTask?.(task.id, null);
                              return;
                            }
                            const person = assignees.find(
                              (a) => a.id === value
                            );
                            if (person) void onAssignTask?.(task.id, person);
                          }}
                        >
                          <option value="">
                            {assignBusyId === task.id ? "…" : "Unassigned"}
                          </option>
                          {assignees.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                          {task.assigneeId &&
                          !assignees.some((a) => a.id === task.assigneeId) ? (
                            <option value={task.assigneeId}>
                              {task.assigneeName || "Current"}
                            </option>
                          ) : null}
                        </select>
                      ) : (
                        <span className="truncate px-1 text-xs text-muted-foreground">
                          {task.assigneeName || "—"}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-end border-r border-border/60 px-1">
                      {interactive ? (
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          aria-label={`Progress for ${task.title}`}
                          className="h-7 w-full rounded border border-transparent bg-transparent px-1 text-right text-xs tabular-nums outline-none hover:border-border focus:border-sky-400"
                          value={progress}
                          disabled={savingId === task.id}
                          onFocus={(e) => {
                            // Snapshot pre-edit value so blur can still PATCH
                            // after onChange already wrote the new % into the store.
                            e.currentTarget.dataset.prevProgress =
                              task.progress == null
                                ? ""
                                : String(task.progress);
                          }}
                          onChange={(e) => {
                            const raw = Number(e.target.value);
                            if (!Number.isFinite(raw)) return;
                            const clamped = Math.min(
                              100,
                              Math.max(0, Math.round(raw))
                            );
                            // Instant bar fill; API save happens on blur.
                            updateTask(
                              task.id,
                              { progress: clamped },
                              { remote: false }
                            );
                          }}
                          onBlur={(e) => {
                            const raw = Number(e.target.value);
                            if (!Number.isFinite(raw)) {
                              return;
                            }
                            const prevRaw = e.currentTarget.dataset.prevProgress;
                            const prev =
                              prevRaw === "" || prevRaw == null
                                ? null
                                : Number(prevRaw);
                            void persistProgress(
                              task.id,
                              raw,
                              Number.isFinite(prev as number)
                                ? (prev as number)
                                : null
                            );
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              (e.target as HTMLInputElement).blur();
                            }
                          }}
                        />
                      ) : (
                        <span className="px-1 text-xs tabular-nums text-muted-foreground">
                          {progress}%
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-end border-r border-border/60 px-1">
                      {interactive ? (
                        <input
                          type="date"
                          aria-label={`Start date for ${task.title}`}
                          className="h-7 w-full min-w-0 rounded border border-transparent bg-transparent px-0.5 text-[10px] tabular-nums outline-none hover:border-border focus:border-sky-400"
                          value={toDateInputValue(task.startDate)}
                          disabled={savingId === task.id}
                          onChange={(e) => {
                            const value = e.target.value;
                            if (!value) return;
                            commitTaskDates(task, value, task.dueDate);
                          }}
                        />
                      ) : (
                        <span className="px-1 text-[10px] tabular-nums text-muted-foreground">
                          {formatShortDate(task.startDate)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-end px-1">
                      {interactive ? (
                        <input
                          type="date"
                          aria-label={`End date for ${task.title}`}
                          className="h-7 w-full min-w-0 rounded border border-transparent bg-transparent px-0.5 text-[10px] tabular-nums outline-none hover:border-border focus:border-sky-400"
                          value={toDateInputValue(task.dueDate)}
                          disabled={savingId === task.id}
                          onChange={(e) => {
                            const value = e.target.value;
                            if (!value) return;
                            commitTaskDates(task, task.startDate, value);
                          }}
                        />
                      ) : (
                        <span className="px-1 text-[10px] tabular-nums text-muted-foreground">
                          {formatShortDate(task.dueDate)}
                        </span>
                      )}
                    </div>
                  </div>
                );
              }
              return (
                <div
                  key={row.key}
                  className={cn(
                    "flex items-center gap-1 border-b border-border px-2",
                    linked && "bg-sky-500/10"
                  )}
                  style={{
                    height: ROW_H,
                    paddingLeft: 8 + row.depth * 14,
                  }}
                >
                  {row.hasChildren ? (
                    <button
                      type="button"
                      className="rounded p-0.5 hover:bg-muted"
                      onClick={() => toggleTask(task.id)}
                      aria-label={
                        expandedTasks.has(task.id) ? "Collapse" : "Expand"
                      }
                    >
                      {expandedTasks.has(task.id) ? (
                        <ChevronDown className="size-3.5 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="size-3.5 text-muted-foreground" />
                      )}
                    </button>
                  ) : (
                    <span className="size-3.5" />
                  )}
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left hover:opacity-80"
                    onClick={() => onOpenTask?.(task.id)}
                  >
                    <p className="truncate text-xs font-medium">{task.title}</p>
                    <p className="truncate text-[10px] text-muted-foreground tabular-nums">
                      {formatShortDate(task.startDate)} –{" "}
                      {formatShortDate(task.dueDate)}
                    </p>
                  </button>
                </div>
              );
            })}
            {rows.length === 0 ? (
              <div
                className="px-4 text-sm text-muted-foreground"
                style={{ lineHeight: "80px" }}
              >
                No schedule rows.
              </div>
            ) : null}
          </div>

          {/* Chart body */}
          <div
            className="relative"
            style={{ width: chartWidth, height: chartHeight }}
          >
            {ticks.map((tick) => (
              <div
                key={`g-${tick.date}`}
                className={cn(
                  "absolute top-0 bottom-0 border-l",
                  tick.major ? "border-border/60" : "border-border/25"
                )}
                style={{ left: tick.x }}
              />
            ))}

            {todayX != null ? (
              <div
                className="pointer-events-none absolute top-0 bottom-0 z-[5] w-px bg-slate-500/70"
                style={{ left: todayX }}
                title="Today"
              >
                <span className="absolute top-1 left-0.5 rounded-sm bg-slate-600 px-1 text-[9px] font-medium text-white">
                  Today
                </span>
              </div>
            ) : null}

            <svg
              className="pointer-events-none absolute inset-0 z-[4]"
              width={chartWidth}
              height={chartHeight}
            >
              {depEdges.map((edge) => {
                const midX = (edge.x1 + edge.x2) / 2;
                const path =
                  Math.abs(edge.y2 - edge.y1) < 2
                    ? `M ${edge.x1} ${edge.y1} L ${edge.x2} ${edge.y2}`
                    : `M ${edge.x1} ${edge.y1} C ${midX} ${edge.y1}, ${midX} ${edge.y2}, ${edge.x2} ${edge.y2}`;
                return (
                  <g key={`${edge.fromId}-${edge.toId}`}>
                    <path
                      d={path}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.25}
                      className="text-muted-foreground/60"
                      markerEnd="url(#gantt-arrow)"
                    />
                  </g>
                );
              })}
              <defs>
                <marker
                  id="gantt-arrow"
                  markerWidth="8"
                  markerHeight="8"
                  refX="6"
                  refY="3"
                  orient="auto"
                >
                  <path
                    d="M0,0 L6,3 L0,6 Z"
                    className="fill-muted-foreground/60"
                  />
                </marker>
              </defs>
            </svg>

            {rows.map((row, index) => {
              const top = rowTops[index];
              const height = rowHeights[index];

              if (row.kind === "sprints") {
                const list = projectSprints.get(row.projectId) ?? [];
                return (
                  <div
                    key={row.key}
                    className="absolute inset-x-0 border-b border-border bg-sky-50/40"
                    style={{ top, height }}
                  >
                    {list.map((sp, i) => {
                      if (!sp.startDate || !sp.endDate) return null;
                      const { left, width } = barGeometry(
                        sp.startDate,
                        sp.endDate
                      );
                      const active = activeSprintId === sp.id;
                      return (
                        <button
                          key={sp.id}
                          type="button"
                          className={cn(
                            "absolute top-1/2 flex -translate-y-1/2 items-center overflow-hidden rounded-full px-2.5 text-[10px] font-semibold shadow-sm transition-shadow",
                            sprintColor(i),
                            active && "ring-2 ring-offset-1 ring-sky-700"
                          )}
                          style={{ left, width: Math.max(width, 72), height: 24 }}
                          title={`${sp.name} · ${formatShortDate(sp.startDate)} → ${formatShortDate(sp.endDate)}`}
                          onClick={() =>
                            setActiveSprintId((prev) =>
                              prev === sp.id ? null : sp.id
                            )
                          }
                        >
                          <span className="truncate">{sp.name}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              }

              if (row.kind === "project") {
                return (
                  <div
                    key={row.key}
                    className="absolute inset-x-0 border-b border-border bg-muted/15"
                    style={{ top, height }}
                  />
                );
              }

              if (row.kind === "hint") {
                return (
                  <div
                    key={row.key}
                    className="absolute inset-x-0 border-b border-border"
                    style={{ top, height }}
                  />
                );
              }

              if (row.kind === "sprint-group") {
                const linked =
                  activeSprintId != null && row.sprintId === activeSprintId;
                return (
                  <div
                    key={row.key}
                    className={cn(
                      "absolute inset-x-0 border-b border-border bg-sky-50/30",
                      linked && "bg-sky-500/10"
                    )}
                    style={{ top, height }}
                  >
                    {row.startDate && row.endDate ? (
                      <div
                        className={cn(
                          "absolute top-1/2 flex -translate-y-1/2 items-center overflow-hidden rounded-full px-2 text-[10px] font-semibold shadow-sm",
                          row.colorIndex >= 0
                            ? sprintColor(row.colorIndex)
                            : "bg-slate-400 text-white"
                        )}
                        style={{
                          ...barGeometry(row.startDate, row.endDate),
                          height: 22,
                        }}
                        title={row.title}
                      >
                        <span className="truncate">{row.title}</span>
                      </div>
                    ) : null}
                  </div>
                );
              }

              if (row.kind === "milestone") {
                const start = row.startDate;
                const end = row.endDate || row.dueDate;
                const fill = Math.max(
                  0,
                  Math.min(
                    100,
                    milestoneProgressDraft[row.milestoneId] ?? row.progress
                  )
                );
                return (
                  <div
                    key={row.key}
                    className="absolute inset-x-0 border-b border-border bg-muted/5"
                    style={{ top, height }}
                  >
                    {start && end ? (
                      <div
                        className="absolute top-1/2 -translate-y-1/2 overflow-hidden rounded-[2px]"
                        style={{
                          ...barGeometry(start, end),
                          height: BAR_H,
                          backgroundColor: GANTT_BAR_MILESTONE_REMAINING,
                        }}
                        title={`${row.title} · ${Math.round(fill)}%`}
                      >
                        <div
                          className="absolute inset-y-0 left-0 transition-[width] duration-150"
                          style={{
                            width: `${fill}%`,
                            backgroundColor: GANTT_BAR_MILESTONE_COMPLETE,
                          }}
                        />
                      </div>
                    ) : row.dueDate ? (
                      <div
                        className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rotate-45"
                        style={{
                          left: dateToX(row.dueDate, rangeStart, pxPerDay),
                          backgroundColor: GANTT_BAR_MILESTONE_REMAINING,
                        }}
                        title={`${row.title} · ${formatShortDate(row.dueDate)}`}
                      />
                    ) : null}
                  </div>
                );
              }

              const task = displayTask(row.task);
              const hasSchedule = Boolean(task.startDate && task.dueDate);
              const { left, width } = hasSchedule
                ? barGeometry(task.startDate, task.dueDate)
                : {
                    // No dates: still show a progress track so % edits are visible.
                    left: 8,
                    width: Math.max(pxPerDay * 5, 96),
                  };
              const canDrag = interactive && !savingId && hasSchedule;
              const linked =
                activeSprintId != null && row.sprintId === activeSprintId;
              const progress = taskProgressPercent(task);
              const outsideSprint =
                hasSchedule &&
                row.sprintId &&
                (() => {
                  const sp = sprintById.get(row.sprintId);
                  if (!sp?.startDate || !sp.endDate) return false;
                  return (
                    task.startDate < sp.startDate || task.dueDate > sp.endDate
                  );
                })();

              return (
                <div
                  key={row.key}
                  className={cn(
                    "absolute inset-x-0 border-b border-border",
                    linked && "bg-violet-500/[0.04]"
                  )}
                  style={{ top, height }}
                >
                  <div
                    className={cn(
                      "absolute top-1/2 -translate-y-1/2 overflow-hidden rounded-[2px]",
                      canDrag ? "cursor-grab active:cursor-grabbing" : "",
                      savingId === task.id ? "opacity-70" : "",
                      drag?.taskId === task.id
                        ? "z-10 outline outline-2 outline-offset-1 outline-violet-400/60"
                        : "",
                      linked &&
                        "outline outline-1 outline-offset-0 outline-violet-400/40",
                      outsideSprint &&
                        "outline outline-1 outline-offset-0 outline-amber-400/70",
                      !hasSchedule && "opacity-80"
                    )}
                    style={{
                      left,
                      width,
                      height: BAR_H,
                      backgroundColor: GANTT_BAR_REMAINING,
                    }}
                    title={
                      hasSchedule
                        ? `${task.title} · ${progress}% complete · ${formatShortDate(task.startDate)} → ${formatShortDate(task.dueDate)}${
                            outsideSprint ? " · outside sprint dates" : ""
                          }`
                        : `${task.title} · ${progress}% complete · set Start/End to place on the calendar`
                    }
                    onPointerDown={
                      canDrag ? (e) => startDrag(e, task, "move") : undefined
                    }
                  >
                    {/* Completed portion (Excel: muted gray over purple remaining) */}
                    <div
                      className="absolute inset-y-0 left-0 transition-[width] duration-150"
                      style={{
                        width: `${progress}%`,
                        backgroundColor: GANTT_BAR_COMPLETE,
                      }}
                    />
                    {canDrag ? (
                      <span
                        className="absolute inset-y-0 left-0 z-[2] w-1.5 cursor-ew-resize hover:bg-white/25"
                        onPointerDown={(e) =>
                          startDrag(e, task, "resize-start")
                        }
                      />
                    ) : null}
                    {canDrag ? (
                      <span
                        className="absolute inset-y-0 right-0 z-[2] w-1.5 cursor-ew-resize hover:bg-white/25"
                        onPointerDown={(e) =>
                          startDrag(e, task, "resize-end")
                        }
                      />
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {activeSprintId ? (
        <p className="text-xs text-sky-800">
          Highlighting{" "}
          <span className="font-medium">
            {sprintById.get(activeSprintId)?.name ?? "sprint"}
          </span>
          {" · "}
          click sprint again to clear
        </p>
      ) : null}
    </div>
  );
}
