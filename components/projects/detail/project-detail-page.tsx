"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ProjectStatusBadge } from "@/components/shared/status-badge";
import { PriorityBadge } from "@/components/shared/priority-badge";
import { ProjectOverviewTab } from "@/components/projects/detail/project-overview-tab";
import { ProjectStoryTab } from "@/components/projects/detail/project-story-tab";
import { ProjectKanban } from "@/components/projects/detail/project-kanban";
import { ProjectTaskTable } from "@/components/projects/detail/project-task-table";
import { ProjectGantt } from "@/components/projects/detail/project-gantt";
import { ProjectMilestones } from "@/components/projects/detail/project-milestones";
import { ProjectScopeTab } from "@/components/projects/detail/project-scope-tab";
import { ProjectProposalStudio } from "@/components/projects/detail/project-proposal-studio";
import { ProjectOnboardingPanel } from "@/components/projects/detail/project-onboarding-panel";
import { ProjectResourceBoard } from "@/components/projects/detail/project-resource-board";
import { ProductionPlanStudio } from "@/components/projects/detail/production-plan-studio";
import { ProjectDocuments } from "@/components/projects/detail/project-documents";
import { ProjectApprovals } from "@/components/projects/detail/project-approvals";
import { ProjectActivity } from "@/components/projects/detail/project-activity";
import { MilestoneFinancePanel } from "@/components/projects/detail/milestone-finance-panel";
import {
  DeleteProjectDialog,
  canDeleteProjects,
} from "@/components/projects/delete-project-dialog";
import { ProjectScopeProgress } from "@/components/shared/project-scope-progress";
import { formatCurrency, formatDate } from "@/lib/format";
import { demoId } from "@/lib/demo-clock";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { useRequiredAuth } from "@/lib/auth-store";
import { useWorkspaceStore } from "@/lib/workspace-store";
import { toast } from "sonner";

interface ProjectDetailPageProps {
  projectId: string;
}

/**
 * Canonical admin project-detail tabs in agency lifecycle order.
 * Values are stable deep-link keys (`?tab=`). Labels are display-only.
 */
export const PROJECT_DETAIL_TABS = [
  { value: "overview", label: "Overview" },
  { value: "story", label: "Story" },
  { value: "scope", label: "Scope" },
  { value: "proposal", label: "Proposal" },
  { value: "documents", label: "Documents" },
  { value: "approvals", label: "Approvals" },
  { value: "onboarding", label: "Onboarding" },
  { value: "production-plan", label: "Production Plan" },
  { value: "milestones", label: "Milestones" },
  { value: "resources", label: "Resources" },
  { value: "timeline", label: "Timeline" },
  { value: "board", label: "Board" },
  { value: "tasks", label: "Tasks" },
  { value: "finance", label: "Finance" },
  { value: "activity", label: "Activity" },
] as const;

export type ProjectDetailTabValue =
  (typeof PROJECT_DETAIL_TABS)[number]["value"];

const PROJECT_DETAIL_TAB_VALUES = new Set<string>(
  PROJECT_DETAIL_TABS.map((t) => t.value)
);

export function ProjectDetailPage({ projectId }: ProjectDetailPageProps) {
  const { user } = useRequiredAuth();
  const searchParams = useSearchParams();
  const {
    hydrated,
    projects,
    tasks,
    milestones,
    addTask,
  } = useWorkspaceStore();
  const tabFromQuery = searchParams.get("tab");
  const [tab, setTab] = useLocalStorage(
    `worksphere.project.${projectId}.tab`,
    "overview"
  );
  const [mountedTab, setMountedTab] = useState(tab);

  useEffect(() => {
    if (tabFromQuery && PROJECT_DETAIL_TAB_VALUES.has(tabFromQuery)) {
      setMountedTab(tabFromQuery);
      setTab(tabFromQuery);
    }
  }, [tabFromQuery, setTab]);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const allowDelete = canDeleteProjects(user.role);

  const project = projects.find((p) => p.id === projectId);

  const projectTasks = useMemo(
    () => tasks.filter((t) => t.projectId === projectId),
    [tasks, projectId]
  );
  const projectMilestones = useMemo(
    () => milestones.filter((m) => m.projectId === projectId),
    [milestones, projectId]
  );

  if (!hydrated || (!project && projects.length === 0)) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border px-6 py-24 text-center">
        <p className="text-base font-semibold">Loading project…</p>
        <p className="text-sm text-muted-foreground">
          Syncing workspace data from the server.
        </p>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border px-6 py-24 text-center">
        <p className="text-base font-semibold">Project not found</p>
        <p className="text-sm text-muted-foreground">
          This project may have been removed or the link is invalid.
        </p>
        <Button render={<Link href="/projects" />} nativeButton={false}>
          Back to projects
        </Button>
      </div>
    );
  }

  function quickAddTask() {
    addTask({
      id: demoId("t"),
      title: "Untitled task",
      description: "New work item",
      projectId: project!.id,
      projectName: project!.name,
      status: "todo",
      priority: "medium",
      startDate: "2026-03-11",
      dueDate: project!.dueDate,
      assigneeId: project!.managerId,
      assigneeName: project!.managerName,
      parentId: null,
      dependsOn: [],
      milestoneId: null,
      order: projectTasks.filter((t) => !t.parentId).length + 1,
    });
    setMountedTab("tasks");
    setTab("tasks");
    toast.success("Task created");
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card px-5 py-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <Button
              variant="ghost"
              size="sm"
              className="mb-2 -ml-2"
              nativeButton={false}
              render={<Link href="/projects" />}
            >
              <ArrowLeft data-icon="inline-start" />
              Projects
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
                {project.name}
              </h1>
              <ProjectStatusBadge status={project.status} />
              <PriorityBadge priority={project.priority} />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {project.clientName} · PM {project.managerName} · Start{" "}
              {formatDate(project.startDate)} · Deadline{" "}
              <span className="font-medium text-foreground">
                {formatDate(project.dueDate)}
              </span>{" "}
              · {formatCurrency(project.spent, project.currency, true)} /{" "}
              {formatCurrency(project.budget, project.currency, true)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={quickAddTask}>
              <Plus data-icon="inline-start" />
              Add task
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setMountedTab("approvals");
                setTab("approvals");
                toast.message("Open Approvals to submit work");
              }}
            >
              Submit for approval
            </Button>
            {allowDelete ? (
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={<Button size="icon-sm" variant="outline" />}
                >
                  <MoreHorizontal className="size-4" />
                  <span className="sr-only">Project actions</span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => setDeleteOpen(true)}
                  >
                    <Trash2 className="size-3.5" />
                    Delete permanently
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        </div>
        <ProjectScopeProgress
          projectId={project.id}
          deliveryProgress={project.progress}
          milestones={projectMilestones}
          variant="header"
          scopesHref={`/projects/${project.id}?tab=proposal`}
        />
      </div>

      <Tabs
        value={mountedTab}
        onValueChange={(value) => {
          if (typeof value === "string") {
            setMountedTab(value);
            setTab(value);
          }
        }}
      >
        <TabsList
          variant="line"
          className="w-full justify-start overflow-x-auto scroll-smooth [-ms-overflow-style:none] [scrollbar-width:thin]"
        >
          {PROJECT_DETAIL_TABS.map((item) => (
            <TabsTrigger
              key={item.value}
              value={item.value}
              className="shrink-0 flex-none px-2.5"
            >
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview" className="mt-4">
          <ProjectOverviewTab
            project={project}
            tasks={projectTasks}
            milestones={projectMilestones}
          />
        </TabsContent>
        <TabsContent value="story" className="mt-4">
          <ProjectStoryTab
            project={project}
            tasks={projectTasks}
            milestones={projectMilestones}
          />
        </TabsContent>
        <TabsContent value="scope" className="mt-4">
          <ProjectScopeTab project={project} />
        </TabsContent>
        <TabsContent value="proposal" className="mt-4">
          <ProjectProposalStudio project={project} />
        </TabsContent>
        <TabsContent value="documents" className="mt-4">
          <ProjectDocuments projectId={project.id} />
        </TabsContent>
        <TabsContent value="approvals" className="mt-4">
          <ProjectApprovals projectId={project.id} />
        </TabsContent>
        <TabsContent value="onboarding" className="mt-4">
          <ProjectOnboardingPanel project={project} />
        </TabsContent>
        <TabsContent value="production-plan" className="mt-4">
          <ProductionPlanStudio project={project} />
        </TabsContent>
        <TabsContent value="milestones" className="mt-4">
          <ProjectMilestones projectId={project.id} />
        </TabsContent>
        <TabsContent value="resources" className="mt-4">
          <ProjectResourceBoard project={project} />
        </TabsContent>
        <TabsContent value="timeline" className="mt-4">
          <ProjectGantt project={project} tasks={projectTasks} interactive />
        </TabsContent>
        <TabsContent value="board" className="mt-4">
          <ProjectKanban projectId={project.id} />
        </TabsContent>
        <TabsContent value="tasks" className="mt-4">
          <ProjectTaskTable project={project} />
        </TabsContent>
        <TabsContent value="finance" className="mt-4">
          <MilestoneFinancePanel projectId={project.id} />
        </TabsContent>
        <TabsContent value="activity" className="mt-4">
          <ProjectActivity projectId={project.id} />
        </TabsContent>
      </Tabs>

      <DeleteProjectDialog
        project={project}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        redirectOnSuccess
      />
    </div>
  );
}
