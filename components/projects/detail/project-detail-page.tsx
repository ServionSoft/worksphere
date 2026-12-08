"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ChevronDown,
  MoreHorizontal,
  Plus,
  Trash2,
} from "lucide-react";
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
import { ProjectHomeTab } from "@/components/projects/detail/project-home-tab";
import { ProjectLifecycleTab } from "@/components/projects/detail/project-lifecycle-tab";
import { ProjectStoryTab } from "@/components/projects/detail/project-story-tab";
import { ProjectKanban } from "@/components/projects/detail/project-kanban";
import { ProjectTaskTable } from "@/components/projects/detail/project-task-table";
import { ProjectGantt } from "@/components/projects/detail/project-gantt";
import { ProjectMilestones } from "@/components/projects/detail/project-milestones";
import { ProjectScopeTab } from "@/components/projects/detail/project-scope-tab";
import { ProjectProposalStudio } from "@/components/projects/detail/project-proposal-studio";
import { ProjectNdaPanel } from "@/components/projects/detail/project-nda-panel";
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
import { SectionCard } from "@/components/shared/section-card";
import { formatCurrency, formatDate } from "@/lib/format";
import { demoId } from "@/lib/demo-clock";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { useRequiredAuth } from "@/lib/auth-store";
import { useWorkspaceStore } from "@/lib/workspace-store";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface ProjectDetailPageProps {
  projectId: string;
}

/** Primary nav — simple words a new teammate understands. */
export const PROJECT_PRIMARY_TABS = [
  { value: "home", label: "Home" },
  { value: "agreement", label: "Client agreement" },
  { value: "lifecycle", label: "Lifecycle" },
  { value: "work", label: "Work" },
  { value: "team", label: "Team" },
  { value: "money", label: "Money" },
  { value: "more", label: "More" },
] as const;

const WORK_VIEWS = [
  { value: "milestones", label: "Milestones" },
  { value: "sprints", label: "Sprints" },
  { value: "board", label: "Board" },
  { value: "tasks", label: "Tasks" },
  { value: "timeline", label: "Timeline" },
  { value: "story", label: "Full story" },
] as const;

const MORE_VIEWS = [
  { value: "approvals", label: "Approvals" },
  { value: "documents", label: "Documents" },
  { value: "onboarding", label: "Onboarding" },
  { value: "activity", label: "Activity" },
  { value: "notes", label: "Raw scope notes" },
] as const;

/** Legacy deep-links still resolve so old URLs keep working. */
const LEGACY_TAB_MAP: Record<string, { tab: string; view?: string }> = {
  overview: { tab: "home" },
  story: { tab: "work", view: "story" },
  scope: { tab: "more", view: "notes" },
  proposal: { tab: "agreement" },
  documents: { tab: "more", view: "documents" },
  approvals: { tab: "more", view: "approvals" },
  onboarding: { tab: "more", view: "onboarding" },
  "production-plan": { tab: "work", view: "milestones" },
  plan: { tab: "work", view: "milestones" },
  milestones: { tab: "work", view: "milestones" },
  sprints: { tab: "work", view: "sprints" },
  resources: { tab: "team" },
  timeline: { tab: "work", view: "timeline" },
  board: { tab: "work", view: "board" },
  tasks: { tab: "work", view: "tasks" },
  finance: { tab: "money" },
  activity: { tab: "more", view: "activity" },
  home: { tab: "home" },
  agreement: { tab: "agreement" },
  lifecycle: { tab: "lifecycle" },
  work: { tab: "work" },
  team: { tab: "team" },
  money: { tab: "money" },
  more: { tab: "more" },
};

/** @deprecated use PROJECT_PRIMARY_TABS — kept for any imports expecting old export */
export const PROJECT_DETAIL_TABS = PROJECT_PRIMARY_TABS;

export type ProjectDetailTabValue =
  (typeof PROJECT_PRIMARY_TABS)[number]["value"];

function resolveTab(raw: string | null): { tab: string; view?: string } {
  if (!raw) return { tab: "home" };
  return LEGACY_TAB_MAP[raw] ?? { tab: "home" };
}

export function ProjectDetailPage({ projectId }: ProjectDetailPageProps) {
  const { user } = useRequiredAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    hydrated,
    projects,
    tasks,
    milestones,
    addTask,
  } = useWorkspaceStore();

  const tabFromQuery = searchParams.get("tab");
  const viewFromQuery = searchParams.get("view");

  const [tab, setTab] = useLocalStorage(
    `worksphere.project.${projectId}.tab.v2`,
    "home"
  );
  const [workView, setWorkView] = useLocalStorage(
    `worksphere.project.${projectId}.workView`,
    "milestones"
  );
  const [moreView, setMoreView] = useLocalStorage(
    `worksphere.project.${projectId}.moreView`,
    "approvals"
  );
  const [mountedTab, setMountedTab] = useState(tab);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const allowDelete = canDeleteProjects(user.role);

  useEffect(() => {
    if (!tabFromQuery) return;
    const next = resolveTab(tabFromQuery);
    setMountedTab(next.tab);
    setTab(next.tab);
    if (next.tab === "work") {
      const raw = viewFromQuery || next.view || "milestones";
      const v = raw === "plan" ? "milestones" : raw;
      if (WORK_VIEWS.some((w) => w.value === v)) setWorkView(v);
    }
    if (next.tab === "more") {
      const v = viewFromQuery || next.view || "approvals";
      if (MORE_VIEWS.some((m) => m.value === v)) setMoreView(v);
    }
  }, [tabFromQuery, viewFromQuery, setTab, setWorkView, setMoreView]);

  const project = projects.find((p) => p.id === projectId);

  const projectTasks = useMemo(
    () => tasks.filter((t) => t.projectId === projectId),
    [tasks, projectId]
  );
  const projectMilestones = useMemo(
    () => milestones.filter((m) => m.projectId === projectId),
    [milestones, projectId]
  );

  function goTab(nextTab: string, view?: string) {
    setMountedTab(nextTab);
    setTab(nextTab);
    if (nextTab === "work" && view) setWorkView(view);
    if (nextTab === "more" && view) setMoreView(view);
    const qs = new URLSearchParams();
    qs.set("tab", nextTab);
    if (view) qs.set("view", view);
    router.replace(`/projects/${projectId}?${qs.toString()}`, { scroll: false });
  }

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
    goTab("work", "tasks");
    toast.success("Task created");
  }

  const activeWorkView =
    workView === "plan"
      ? "milestones"
      : WORK_VIEWS.some((w) => w.value === workView)
        ? workView
        : "milestones";
  const activeMoreView =
    MORE_VIEWS.some((m) => m.value === moreView) ? moreView : "approvals";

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
              {project.clientName} · PM {project.managerName} ·{" "}
              {formatDate(project.startDate)} →{" "}
              <span className="font-medium text-foreground">
                {formatDate(project.dueDate)}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => goTab("agreement")}
            >
              Client agreement
            </Button>
            <Button size="sm" variant="outline" onClick={quickAddTask}>
              <Plus data-icon="inline-start" />
              Add task
            </Button>
            <Button size="sm" onClick={() => goTab("more", "approvals")}>
              Approvals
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
          scopesHref={`/projects/${project.id}?tab=agreement`}
        />
        <p className="text-xs text-muted-foreground">
          {project.status === "completed" ? (
            <>
              <span className="font-medium text-emerald-700 dark:text-emerald-400">
                Project completed
              </span>
              {" · "}
              Client can still send a new file / scope — open Client agreement to
              start the next cycle.
            </>
          ) : (
            <>
              Cycle:{" "}
              <span className="text-foreground">Agree</span> →{" "}
              <span className="text-foreground">Work</span> →{" "}
              <span className="text-foreground">Approve</span> →{" "}
              <span className="text-foreground">Payment / DONE</span>
              {" · "}
              New pages = new agreement + new milestones
              {project.budget > 0
                ? ` · Budget ${formatCurrency(project.budget, project.currency, true)}`
                : null}
            </>
          )}
        </p>
      </div>

      <Tabs
        value={mountedTab}
        onValueChange={(value) => {
          if (typeof value === "string") goTab(value);
        }}
      >
        <TabsList
          variant="line"
          className="w-full justify-start overflow-x-auto scroll-smooth [-ms-overflow-style:none] [scrollbar-width:thin]"
        >
          {PROJECT_PRIMARY_TABS.map((item) => (
            <TabsTrigger
              key={item.value}
              value={item.value}
              className="shrink-0 flex-none px-2.5"
            >
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="home" className="mt-4">
          <ProjectHomeTab
            project={project}
            tasks={projectTasks}
            milestones={projectMilestones}
            onGo={(t) => goTab(t)}
          />
        </TabsContent>

        <TabsContent value="agreement" className="mt-4">
          <div className="mb-4 rounded-md border border-border bg-muted/20 px-3.5 py-3">
            <p className="text-sm font-medium">Client agreement</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              This is what you send the client: proposals, prices, and milestone
              packages. When they approve, work can start. New scope additions
              also show up here. NDA lives here too — unsigned NDA blocks
              production-ready onboarding.
            </p>
          </div>
          <div className="space-y-4">
            <ProjectNdaPanel project={project} />
            <ProjectProposalStudio project={project} />
          </div>
        </TabsContent>

        <TabsContent value="lifecycle" className="mt-4">
          <ProjectLifecycleTab
            project={project}
            milestones={projectMilestones}
            tasks={projectTasks}
          />
        </TabsContent>

        <TabsContent value="work" className="mt-4">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium">Work</p>
              <p className="text-xs text-muted-foreground">
                Milestones and sprints are separate. Then board, tasks, and the
                full delivery story.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {WORK_VIEWS.map((v) => (
                <Button
                  key={v.value}
                  size="sm"
                  variant={activeWorkView === v.value ? "default" : "outline"}
                  className={cn(activeWorkView === v.value && "pointer-events-none")}
                  onClick={() => goTab("work", v.value)}
                >
                  {v.label}
                </Button>
              ))}
            </div>
          </div>

          {activeWorkView === "milestones" ? (
            <div className="space-y-4">
              <ProjectMilestones projectId={project.id} />
              <ProductionPlanStudio project={project} sections="milestones" />
            </div>
          ) : null}
          {activeWorkView === "sprints" ? (
            <ProductionPlanStudio project={project} sections="sprints" />
          ) : null}
          {activeWorkView === "board" ? (
            <ProjectKanban projectId={project.id} />
          ) : null}
          {activeWorkView === "tasks" ? (
            <ProjectTaskTable project={project} />
          ) : null}
          {activeWorkView === "timeline" ? (
            <ProjectGantt project={project} tasks={projectTasks} interactive />
          ) : null}
          {activeWorkView === "story" ? (
            <ProjectStoryTab
              project={project}
              tasks={projectTasks}
              milestones={projectMilestones}
            />
          ) : null}
        </TabsContent>

        <TabsContent value="team" className="mt-4">
          <div className="mb-4 rounded-md border border-border bg-muted/20 px-3.5 py-3">
            <p className="text-sm font-medium">Team</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Who is working on this project — assign people to milestones and
              tasks.
            </p>
          </div>
          <ProjectResourceBoard project={project} />
        </TabsContent>

        <TabsContent value="money" className="mt-4">
          <div className="mb-4 rounded-md border border-border bg-muted/20 px-3.5 py-3">
            <p className="text-sm font-medium">Money</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Client prices, developer budgets, and milestone finance for this
              project.
            </p>
          </div>
          <MilestoneFinancePanel projectId={project.id} />
        </TabsContent>

        <TabsContent value="more" className="mt-4">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium">More</p>
              <p className="text-xs text-muted-foreground">
                Extra tools — still available, just not in the way on day one.
              </p>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button size="sm" variant="outline">
                    {MORE_VIEWS.find((m) => m.value === activeMoreView)?.label ||
                      "Choose"}
                    <ChevronDown data-icon="inline-end" />
                  </Button>
                }
              />
              <DropdownMenuContent align="end">
                {MORE_VIEWS.map((m) => (
                  <DropdownMenuItem
                    key={m.value}
                    onClick={() => goTab("more", m.value)}
                  >
                    {m.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <div className="mb-3 flex flex-wrap gap-1.5">
            {MORE_VIEWS.map((v) => (
              <Button
                key={v.value}
                size="sm"
                variant={activeMoreView === v.value ? "default" : "outline"}
                onClick={() => goTab("more", v.value)}
              >
                {v.label}
              </Button>
            ))}
          </div>

          {activeMoreView === "approvals" ? (
            <ProjectApprovals projectId={project.id} />
          ) : null}
          {activeMoreView === "documents" ? (
            <ProjectDocuments projectId={project.id} />
          ) : null}
          {activeMoreView === "onboarding" ? (
            <ProjectOnboardingPanel project={project} />
          ) : null}
          {activeMoreView === "activity" ? (
            <ProjectActivity projectId={project.id} />
          ) : null}
          {activeMoreView === "notes" ? (
            <SectionCard
              title="Raw scope notes"
              description="Internal intake notes — the client-facing package lives under Client agreement."
            >
              <ProjectScopeTab project={project} />
            </SectionCard>
          ) : null}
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
