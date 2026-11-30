"use client";

import { useMemo, useState } from "react";
import { WorkspaceGantt } from "@/components/gantt/workspace-gantt";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { TaskStatus } from "@/lib/types";
import { useWorkspaceStore } from "@/lib/workspace-store";

const statusLabels: Record<TaskStatus, string> = {
  todo: "To Do",
  in_progress: "In Progress",
  review: "Review",
  done: "Done",
  blocked: "Blocked",
};

export function GlobalTimeline() {
  const { tasks, projects, milestones } = useWorkspaceStore();
  const [projectFilter, setProjectFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | TaskStatus>("all");

  const visibleProjects = useMemo(() => {
    const active = projects.filter((p) => !p.archived);
    if (projectFilter === "all") return active;
    return active.filter((p) => p.id === projectFilter);
  }, [projects, projectFilter]);

  const visibleTasks = useMemo(() => {
    const projectIds = new Set(visibleProjects.map((p) => p.id));
    return tasks.filter((t) => {
      if (!projectIds.has(t.projectId)) return false;
      if (statusFilter === "all") return true;
      return t.status === statusFilter;
    });
  }, [tasks, visibleProjects, statusFilter]);

  const visibleMilestones = useMemo(() => {
    const projectIds = new Set(visibleProjects.map((p) => p.id));
    return milestones.filter((m) => projectIds.has(m.projectId));
  }, [milestones, visibleProjects]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Timeline & Gantt"
        description="Cross-project schedule with milestones, dependencies, and drag-to-reschedule."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={projectFilter}
              onValueChange={(v) => v && setProjectFilter(v)}
            >
              <SelectTrigger className="min-w-40">
                <SelectValue>
                  {projectFilter === "all"
                    ? "All projects"
                    : projects.find((p) => p.id === projectFilter)?.name ??
                      "Project"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="all">All projects</SelectItem>
                  {projects
                    .filter((p) => !p.archived)
                    .map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                </SelectGroup>
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(v) =>
                v && setStatusFilter(v as "all" | TaskStatus)
              }
            >
              <SelectTrigger className="min-w-36">
                <SelectValue>
                  {statusFilter === "all"
                    ? "All statuses"
                    : statusLabels[statusFilter]}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="all">All statuses</SelectItem>
                  {(Object.keys(statusLabels) as TaskStatus[]).map((s) => (
                    <SelectItem key={s} value={s}>
                      {statusLabels[s]}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        }
      />

      <SectionCard
        title="Workspace timeline"
        description={`${visibleTasks.filter((t) => !t.parentId).length} parent tasks · ${visibleMilestones.length} milestones`}
        bodyClassName="p-4"
      >
        <WorkspaceGantt
          projects={visibleProjects}
          tasks={visibleTasks}
          milestones={visibleMilestones}
          interactive
        />
      </SectionCard>
    </div>
  );
}
