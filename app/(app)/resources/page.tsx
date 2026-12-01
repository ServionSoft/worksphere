"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { ProjectResourceBoard } from "@/components/projects/detail/project-resource-board";
import { useWorkspaceStore } from "@/lib/workspace-store";

export default function ResourcesPage() {
  const { projects } = useWorkspaceStore();
  const active = useMemo(
    () => projects.filter((p) => p.status !== "completed"),
    [projects]
  );
  const [projectId, setProjectId] = useState(active[0]?.id ?? "");
  const project =
    active.find((p) => p.id === projectId) ?? active[0] ?? null;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Resource allocation"
        description="Assign internal developers by skill and workload. External work stays on Marketplace."
        actions={
          <select
            className="h-9 w-[240px] rounded-md border border-input bg-background px-2 text-sm"
            value={project?.id ?? ""}
            onChange={(e) => setProjectId(e.target.value)}
          >
            {active.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        }
      />
      {project ? (
        <ProjectResourceBoard project={project} />
      ) : (
        <p className="text-sm text-muted-foreground">No projects available.</p>
      )}
    </div>
  );
}
