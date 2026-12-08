"use client";

import { useMemo } from "react";
import { WorkspaceGantt } from "@/components/gantt/workspace-gantt";
import { SectionCard } from "@/components/shared/section-card";
import type { Project, Task } from "@/lib/types";
import { useWorkspaceStore } from "@/lib/workspace-store";

interface ProjectGanttProps {
  project: Project;
  tasks: Task[];
  /** Admin can drag bars; developer timeline is read-only. */
  interactive?: boolean;
  onOpenTask?: (taskId: string) => void;
  onOpenMilestone?: (milestoneId: string) => void;
}

export function ProjectGantt({
  project,
  tasks,
  interactive = false,
  onOpenTask,
  onOpenMilestone,
}: ProjectGanttProps) {
  const { milestones } = useWorkspaceStore();

  const projectMilestones = useMemo(
    () => milestones.filter((m) => m.projectId === project.id),
    [milestones, project.id]
  );

  return (
    <SectionCard title="Timeline" bodyClassName="p-4">
      <WorkspaceGantt
        projects={[project]}
        tasks={tasks}
        milestones={projectMilestones}
        interactive={interactive}
        singleProject
        onOpenTask={onOpenTask}
        onOpenMilestone={onOpenMilestone}
      />
    </SectionCard>
  );
}
