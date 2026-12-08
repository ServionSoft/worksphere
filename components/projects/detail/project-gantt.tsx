"use client";

import { useEffect, useMemo, useState } from "react";
import { WorkspaceGantt } from "@/components/gantt/workspace-gantt";
import { SectionCard } from "@/components/shared/section-card";
import {
  listApiProjectSprints,
  type Sprint,
} from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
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
  const { milestones, workspace } = useWorkspaceStore();
  const [sprints, setSprints] = useState<Sprint[]>([]);

  const projectMilestones = useMemo(
    () => milestones.filter((m) => m.projectId === project.id),
    [milestones, project.id]
  );

  useEffect(() => {
    if (!isApiDataSource() || !workspace?.id) {
      setSprints([]);
      return;
    }
    let cancelled = false;
    void listApiProjectSprints(workspace.id, project.id)
      .then((rows) => {
        if (!cancelled) setSprints(rows);
      })
      .catch(() => {
        if (!cancelled) setSprints([]);
      });
    return () => {
      cancelled = true;
    };
  }, [workspace?.id, project.id]);

  return (
    <SectionCard title="Timeline" bodyClassName="p-4">
      <WorkspaceGantt
        projects={[project]}
        tasks={tasks}
        milestones={projectMilestones}
        sprints={sprints}
        interactive={interactive}
        singleProject
        onOpenTask={onOpenTask}
        onOpenMilestone={onOpenMilestone}
      />
    </SectionCard>
  );
}
