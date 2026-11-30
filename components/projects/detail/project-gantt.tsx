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
}

export function ProjectGantt({
  project,
  tasks,
  interactive = false,
}: ProjectGanttProps) {
  const { milestones } = useWorkspaceStore();

  const projectMilestones = useMemo(
    () => milestones.filter((m) => m.projectId === project.id),
    [milestones, project.id]
  );

  return (
    <SectionCard
      title="Timeline & Gantt"
      description={
        interactive
          ? "Schedule across the project — drag bars to reschedule."
          : "Schedule across the project window."
      }
      bodyClassName="p-4"
    >
      <WorkspaceGantt
        projects={[project]}
        tasks={tasks}
        milestones={projectMilestones}
        interactive={interactive}
        singleProject
      />
    </SectionCard>
  );
}
