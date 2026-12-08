"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { patchApiTask } from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import { formatShortDate } from "@/lib/format";
import type { Milestone, Project, Task } from "@/lib/types";
import { taskBarClass as statusColors } from "@/lib/status-colors";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/lib/workspace-store";
import {
  PX_PER_DAY,
  addDays,
  buildTicks,
  clampRange,
  computeRange,
  dateToX,
  diffDays,
  toIsoDay,
  type GanttZoom,
} from "@/components/gantt/gantt-scale";

const LEFT_W = 280;
const ROW_H = 40;
const HEADER_H = 36;
const BAR_H = 22;

type Row =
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
    }
  | {
      kind: "task";
      key: string;
      projectId: string;
      task: Task;
      depth: number;
      hasChildren: boolean;
    };

export interface WorkspaceGanttProps {
  projects: Project[];
  tasks: Task[];
  milestones: Milestone[];
  interactive?: boolean;
  /** When set, hide project group headers (single-project view). */
  singleProject?: boolean;
  className?: string;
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

export function WorkspaceGantt({
  projects,
  tasks,
  milestones,
  interactive = false,
  singleProject = false,
  className,
  onOpenTask,
  onOpenMilestone,
}: WorkspaceGanttProps) {
  const { updateTask, workspaceId } = useWorkspaceStore();
  const [zoom, setZoom] = useState<GanttZoom>("week");
  const [collapsedProjects, setCollapsedProjects] = useState<Set<string>>(
    () => new Set()
  );
  const [expandedTasks, setExpandedTasks] = useState<Set<string>>(
    () => new Set()
  );
  const [drag, setDrag] = useState<DragState | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const dragRef = useRef<DragState | null>(null);

  const pxPerDay = PX_PER_DAY[zoom];
  const apiMode = isApiDataSource();

  const taskById = useMemo(() => {
    const map = new Map<string, Task>();
    for (const t of tasks) map.set(t.id, t);
    return map;
  }, [tasks]);

  const childrenByParent = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of tasks) {
      if (!t.parentId) continue;
      const list = map.get(t.parentId) ?? [];
      list.push(t);
      map.set(t.parentId, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.startDate.localeCompare(b.startDate) || a.order - b.order);
    }
    return map;
  }, [tasks]);

  const rows = useMemo(() => {
    const out: Row[] = [];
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
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      for (const m of projectMilestones) {
        out.push({
          kind: "milestone",
          key: `m-${m.id}`,
          projectId: project.id,
          milestoneId: m.id,
          title: m.title,
          dueDate: m.dueDate,
          status: m.status,
        });
      }

      const parents = tasks
        .filter((t) => t.projectId === project.id && !t.parentId)
        .sort(
          (a, b) =>
            a.startDate.localeCompare(b.startDate) || a.order - b.order
        );
      for (const parent of parents) {
        const kids = childrenByParent.get(parent.id) ?? [];
        out.push({
          kind: "task",
          key: `t-${parent.id}`,
          projectId: project.id,
          task: parent,
          depth: 0,
          hasChildren: kids.length > 0,
        });
        if (expandedTasks.has(parent.id)) {
          for (const child of kids) {
            out.push({
              kind: "task",
              key: `t-${child.id}`,
              projectId: project.id,
              task: child,
              depth: 1,
              hasChildren: false,
            });
          }
        }
      }
    }
    return out;
  }, [
    projects,
    tasks,
    milestones,
    collapsedProjects,
    expandedTasks,
    childrenByParent,
    singleProject,
  ]);

  const displayTask = useCallback(
    (task: Task): Task => {
      if (drag?.taskId === task.id) {
        return {
          ...task,
          startDate: drag.liveStart,
          dueDate: drag.liveDue,
        };
      }
      return task;
    },
    [drag]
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
      if (m.dueDate) dates.push(m.dueDate);
    }
    if (drag) {
      dates.push(drag.liveStart, drag.liveDue);
    }
    const range = computeRange(dates, zoom === "day" ? 3 : zoom === "week" ? 7 : 14);
    const width = Math.max(
      640,
      (diffDays(range.start, range.end) + 1) * pxPerDay
    );
    return { rangeStart: range.start, rangeEnd: range.end, chartWidth: width };
  }, [projects, tasks, milestones, zoom, pxPerDay, drag]);

  const ticks = useMemo(
    () => buildTicks(rangeStart, rangeEnd, zoom, pxPerDay),
    [rangeStart, rangeEnd, zoom, pxPerDay]
  );

  const todayX = useMemo(() => {
    const today = toIsoDay(new Date());
    if (today < rangeStart || today > rangeEnd) return null;
    return dateToX(today, rangeStart, pxPerDay);
  }, [rangeStart, rangeEnd, pxPerDay]);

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
          y1: fromIdx * ROW_H + ROW_H / 2,
          x2: toLeft,
          y2: toIdx * ROW_H + ROW_H / 2,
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
    (
      e: React.PointerEvent,
      task: Task,
      mode: DragMode
    ) => {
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
        <span className="ml-auto text-xs text-muted-foreground tabular-nums">
          {formatShortDate(rangeStart)} – {formatShortDate(rangeEnd)}
          {interactive ? " · drag bars to reschedule" : ""}
        </span>
      </div>

      <div className="overflow-auto rounded-xl border border-border bg-card">
        <div
          className="grid"
          style={{ gridTemplateColumns: `${LEFT_W}px ${chartWidth}px` }}
        >
          {/* Header */}
          <div
            className="sticky left-0 z-20 border-b border-r border-border bg-muted/40 px-3 text-xs font-medium text-muted-foreground"
            style={{ height: HEADER_H, lineHeight: `${HEADER_H}px` }}
          >
            Schedule
          </div>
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
                return (
                  <button
                    key={row.key}
                    type="button"
                    className="flex w-full items-center gap-2 border-b border-border px-3 text-left hover:bg-muted/40"
                    style={{ height: ROW_H }}
                    onClick={() => onOpenMilestone?.(row.milestoneId)}
                  >
                    <span className="size-2 rotate-45 bg-sky-500" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium">{row.title}</p>
                      <p className="text-[10px] text-muted-foreground tabular-nums">
                        Phase · {formatShortDate(row.dueDate)}
                      </p>
                    </div>
                  </button>
                );
              }
              const task = displayTask(row.task);
              return (
                <div
                  key={row.key}
                  className="flex items-center gap-1 border-b border-border px-2"
                  style={{ height: ROW_H, paddingLeft: 8 + row.depth * 14 }}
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
                      {task.assigneeName ? ` · ${task.assigneeName.split(" ")[0]}` : ""}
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
            style={{
              width: chartWidth,
              height: Math.max(rows.length * ROW_H, 80),
            }}
          >
            {/* Grid lines */}
            {ticks
              .filter((t) => t.major)
              .map((tick) => (
                <div
                  key={`g-${tick.date}`}
                  className="absolute top-0 bottom-0 border-l border-border/50"
                  style={{ left: tick.x }}
                />
              ))}

            {todayX != null ? (
              <div
                className="pointer-events-none absolute top-0 bottom-0 z-[5] w-px bg-rose-500"
                style={{ left: todayX }}
                title="Today"
              >
                <span className="absolute top-1 left-1 rounded bg-rose-500 px-1 text-[9px] font-medium text-white">
                  Today
                </span>
              </div>
            ) : null}

            {/* Dependency arrows */}
            <svg
              className="pointer-events-none absolute inset-0 z-[4]"
              width={chartWidth}
              height={Math.max(rows.length * ROW_H, 80)}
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
                  <path d="M0,0 L6,3 L0,6 Z" className="fill-muted-foreground/60" />
                </marker>
              </defs>
            </svg>

            {rows.map((row, index) => {
              const top = index * ROW_H;
              if (row.kind === "project") {
                return (
                  <div
                    key={row.key}
                    className="absolute inset-x-0 border-b border-border bg-muted/15"
                    style={{ top, height: ROW_H }}
                  />
                );
              }
              if (row.kind === "milestone") {
                const x = dateToX(row.dueDate, rangeStart, pxPerDay);
                return (
                  <div
                    key={row.key}
                    className="absolute inset-x-0 border-b border-border"
                    style={{ top, height: ROW_H }}
                  >
                    <div
                      className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-amber-500 shadow-sm"
                      style={{ left: x }}
                      title={`${row.title} · ${formatShortDate(row.dueDate)}`}
                    />
                  </div>
                );
              }

              const task = displayTask(row.task);
              const { left, width } = barGeometry(task.startDate, task.dueDate);
              const canDrag = interactive && !savingId;

              return (
                <div
                  key={row.key}
                  className="absolute inset-x-0 border-b border-border"
                  style={{ top, height: ROW_H }}
                >
                  <div
                    className={cn(
                      "absolute top-1/2 flex -translate-y-1/2 items-center overflow-hidden rounded-md px-1.5 text-[10px] font-medium text-white shadow-sm",
                      statusColors[task.status],
                      canDrag ? "cursor-grab active:cursor-grabbing" : "",
                      savingId === task.id ? "opacity-70" : "",
                      drag?.taskId === task.id ? "z-10 ring-2 ring-primary/40" : ""
                    )}
                    style={{ left, width, height: BAR_H }}
                    title={`${task.title} (${task.status})`}
                    onPointerDown={
                      canDrag
                        ? (e) => startDrag(e, row.task, "move")
                        : undefined
                    }
                  >
                    {canDrag ? (
                      <span
                        className="absolute inset-y-0 left-0 w-1.5 cursor-ew-resize hover:bg-white/30"
                        onPointerDown={(e) =>
                          startDrag(e, row.task, "resize-start")
                        }
                      />
                    ) : null}
                    <span className="pointer-events-none truncate leading-[22px]">
                      {task.assigneeName?.split(" ")[0] || task.title}
                    </span>
                    {canDrag ? (
                      <span
                        className="absolute inset-y-0 right-0 w-1.5 cursor-ew-resize hover:bg-white/30"
                        onPointerDown={(e) =>
                          startDrag(e, row.task, "resize-end")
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
    </div>
  );
}
