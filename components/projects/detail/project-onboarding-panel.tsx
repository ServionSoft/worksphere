"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AdminOverrideBanner,
  AdminOverrideStatusBadge,
} from "@/components/projects/detail/admin-override-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { SectionCard } from "@/components/shared/section-card";
import {
  getApiProjectBaseline,
  getApiProjectOnboarding,
  patchApiProjectOnboarding,
  type ContractBaseline,
  type ProjectOnboarding,
} from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import { formatCurrency, formatDate } from "@/lib/format";
import type { Project } from "@/lib/types";
import { useWorkspaceStore } from "@/lib/workspace-store";

const STEP_LABELS: Record<string, string> = {
  baselineLinked: "Contract baseline linked",
  pmAssigned: "Project manager assigned",
  budgetSynced: "Contract budget synced",
  timelineConfirmed: "Timeline confirmed with baseline",
  ndaSigned: "Client NDA signed",
  kickoffNoted: "Kickoff notes recorded (optional)",
};

export function ProjectOnboardingPanel({ project }: { project: Project }) {
  const { workspaceId, setWorkspaceId } = useWorkspaceStore();
  const [onboarding, setOnboarding] = useState<ProjectOnboarding | null>(null);
  const [baseline, setBaseline] = useState<ContractBaseline | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (!isApiDataSource() || !workspaceId) return;
    try {
      const [o, b] = await Promise.all([
        getApiProjectOnboarding(workspaceId, project.id),
        getApiProjectBaseline(workspaceId, project.id).catch(() => null),
      ]);
      setOnboarding(o);
      setBaseline(b);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load onboarding");
    }
  }, [workspaceId, project.id]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function toggle(key: keyof ProjectOnboarding["checklist"], value: boolean) {
    if (!workspaceId || !onboarding) return;
    if (key === "baselineLinked" || key === "pmAssigned") return;
    setBusy(true);
    try {
      const next = await patchApiProjectOnboarding(workspaceId, project.id, {
        checklist: { ...onboarding.checklist, [key]: value },
      });
      setOnboarding(next);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusy(false);
    }
  }

  async function markReady() {
    if (!workspaceId) return;
    setBusy(true);
    try {
      const next = await patchApiProjectOnboarding(workspaceId, project.id, {
        markReady: true,
      });
      setOnboarding(next);
      toast.success("Project marked production-ready");
      setWorkspaceId(workspaceId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Cannot mark ready");
    } finally {
      setBusy(false);
    }
  }

  if (!isApiDataSource()) {
    return (
      <SectionCard title="Onboarding">
        <p className="text-sm text-muted-foreground">Requires API mode.</p>
      </SectionCard>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <AdminOverrideBanner
        projectId={project.id}
        onAuthorized={() => void reload()}
      />
      <SectionCard
        title="Project onboarding"
        description="Complete required steps after client approval. Production plan approval stays blocked until ready."
        action={
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void reload()}>
              Refresh
            </Button>
            <Button
              size="sm"
              disabled={busy || onboarding?.productionReady}
              onClick={() => void markReady()}
            >
              Mark production-ready
            </Button>
          </div>
        }
      >
        {!onboarding ? (
          <p className="text-sm text-muted-foreground">
            No onboarding state yet. Approve a client proposal to create the contract baseline.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{onboarding.status}</Badge>
              {onboarding.productionReady ? (
                <Badge variant="secondary">Production-ready</Badge>
              ) : (
                <span className="text-xs text-muted-foreground">
                  Missing: {onboarding.missingSteps.join(", ") || "—"}
                </span>
              )}
              {onboarding.adminOverrideActive ? (
                <AdminOverrideStatusBadge />
              ) : null}
            </div>
            <ul className="space-y-2">
              {(Object.keys(STEP_LABELS) as (keyof ProjectOnboarding["checklist"])[]).map(
                (key) => (
                  <li key={key} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={onboarding.checklist[key]}
                      disabled={
                        busy ||
                        key === "baselineLinked" ||
                        key === "pmAssigned" ||
                        key === "ndaSigned" ||
                        onboarding.productionReady
                      }
                      onCheckedChange={(v) => void toggle(key, Boolean(v))}
                    />
                    <span>{STEP_LABELS[key]}</span>
                  </li>
                )
              )}
            </ul>
          </div>
        )}
      </SectionCard>

      {baseline ? (
        <SectionCard title={`Contract baseline v${baseline.baselineNumber}`}>
          <p className="text-sm text-muted-foreground">
            Approved {formatDate(baseline.approvedAt)} ·{" "}
            {formatCurrency(baseline.totalClientPrice, baseline.currency)} · scope
            version {String(baseline.snapshot.versionNumber ?? "")}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            Immutable. Production plan edits cannot change this snapshot.
          </p>
        </SectionCard>
      ) : null}
    </div>
  );
}
