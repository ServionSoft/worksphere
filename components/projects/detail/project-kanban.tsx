"use client";

import { useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  closestCorners,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
  useDroppable,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { PriorityBadge } from "@/components/shared/priority-badge";
import { boardColumnTint } from "@/lib/status-colors";
import { formatShortDate } from "@/lib/format";
import { useWorkspaceStore } from "@/lib/workspace-store";
import type { Task, TaskStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const columns: Array<{ id: TaskStatus; title: string }> = [
  { id: "todo", title: "To Do" },
  { id: "in_progress", title: "In Progress" },
  { id: "review", title: "Review" },
  { id: "blocked", title: "Blocked" },
  { id: "done", title: "Done" },
];

function columnDropId(status: TaskStatus) {
  return `column:${status}`;
}

function parseColumnStatus(id: string): TaskStatus | null {
  if (!id.startsWith("column:")) return null;
  const status = id.slice("column:".length) as TaskStatus;
  return columns.some((c) => c.id === status) ? status : null;
}

const boardCollision: CollisionDetection = (args) => {
  const pointerHits = pointerWithin(args);
  if (pointerHits.length > 0) return pointerHits;
  const rectHits = rectIntersection(args);
  if (rectHits.length > 0) return rectHits;
  return closestCorners(args);
};

interface ProjectKanbanProps {
  projectId: string;
  onOpenTask?: (taskId: string) => void;
}

export function ProjectKanban({ projectId, onOpenTask }: ProjectKanbanProps) {
  const { tasks, updateTaskStatus } = useWorkspaceStore();
  const [activeId, setActiveId] = useState<string | null>(null);

  const projectTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.projectId === projectId && !t.parentId)
        .sort((a, b) => a.order - b.order),
    [tasks, projectId]
  );

  const activeTask = projectTasks.find((t) => t.id === activeId) ?? null;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 6 },
    })
  );

  function onDragStart(event: DragStartEvent) {
    setActiveId(String(event.active.id));
  }

  function resolveDropStatus(overId: string, overData: unknown): TaskStatus | null {
    const data = overData as
      | { type?: string; status?: TaskStatus }
      | undefined;
    if (data?.type === "column" && data.status) return data.status;
    if (data?.type === "task" && data.status) return data.status;
    const fromColumn = parseColumnStatus(overId);
    if (fromColumn) return fromColumn;
    return projectTasks.find((t) => t.id === overId)?.status ?? null;
  }

  function onDragEnd(event: DragEndEvent) {
    setActiveId(null);
    const { active, over } = event;
    if (!over) return;

    const taskId = String(active.id);
    const nextStatus = resolveDropStatus(String(over.id), over.data.current);
    if (!nextStatus) return;

    const current = projectTasks.find((t) => t.id === taskId);
    if (!current || current.status === nextStatus) return;

    updateTaskStatus(taskId, nextStatus);
    toast.success("Task moved", {
      description: `${current.title} → ${columns.find((c) => c.id === nextStatus)?.title}`,
    });
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={boardCollision}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActiveId(null)}
    >
      <div className="flex gap-3 overflow-x-auto pb-2">
        {columns.map((column) => {
          const items = projectTasks.filter((t) => t.status === column.id);
          return (
            <KanbanColumn
              key={column.id}
              id={column.id}
              title={column.title}
              count={items.length}
              tasks={items}
              onOpenTask={onOpenTask}
            />
          );
        })}
      </div>
      <DragOverlay dropAnimation={null}>
        {activeTask ? <TaskCard task={activeTask} dragging /> : null}
      </DragOverlay>
    </DndContext>
  );
}

function KanbanColumn({
  id,
  title,
  count,
  tasks,
  onOpenTask,
}: {
  id: TaskStatus;
  title: string;
  count: number;
  tasks: Task[];
  onOpenTask?: (taskId: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: columnDropId(id),
    data: { type: "column", status: id },
  });

  return (
    <div
      className={cn(
        "flex w-72 shrink-0 flex-col rounded-xl border border-border",
        boardColumnTint[id],
        isOver && "ring-2 ring-sky-400/50"
      )}
    >
      <div className="flex items-center justify-between px-3 py-2.5">
        <h3 className="text-xs font-semibold tracking-wide text-foreground uppercase">
          {title}
        </h3>
        <span className="rounded-md bg-background px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
          {count}
        </span>
      </div>
      <SortableContext
        items={tasks.map((t) => t.id)}
        strategy={verticalListSortingStrategy}
      >
        <div
          ref={setNodeRef}
          className="flex min-h-40 flex-1 flex-col gap-2 px-2 pb-3"
        >
          {tasks.map((task) => (
            <SortableTaskCard
              key={task.id}
              task={task}
              onOpenTask={onOpenTask}
            />
          ))}
          {tasks.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border/80 px-3 py-8 text-center text-[11px] text-muted-foreground">
              Drop here
            </div>
          ) : null}
        </div>
      </SortableContext>
    </div>
  );
}

function SortableTaskCard({
  task,
  onOpenTask,
}: {
  task: Task;
  onOpenTask?: (taskId: string) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: { type: "task", status: task.status },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "touch-none",
        isDragging && "opacity-30"
      )}
    >
      <TaskCard
        task={task}
        dragHandleProps={{ ...attributes, ...listeners }}
        onOpen={() => onOpenTask?.(task.id)}
      />
    </div>
  );
}

function TaskCard({
  task,
  dragging,
  dragHandleProps,
  onOpen,
}: {
  task: Task;
  dragging?: boolean;
  dragHandleProps?: Record<string, unknown>;
  onOpen?: () => void;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border border-border bg-card p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]",
        dragging && "shadow-lg ring-2 ring-sky-400/40"
      )}
    >
      <div className="flex items-start gap-1.5">
        <button
          type="button"
          className="mt-0.5 cursor-grab touch-none text-muted-foreground active:cursor-grabbing"
          aria-label="Drag task"
          {...dragHandleProps}
        >
          <GripVertical className="size-3.5" />
        </button>
        <button
          type="button"
          className="min-w-0 flex-1 text-left"
          onClick={onOpen}
        >
          <p className="text-sm font-medium leading-snug text-foreground">
            {task.title}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {task.assigneeName} · {formatShortDate(task.dueDate)}
          </p>
          <div className="mt-2">
            <PriorityBadge priority={task.priority} />
          </div>
        </button>
      </div>
    </div>
  );
}
