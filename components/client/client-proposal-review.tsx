"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ProposalPreview } from "@/components/projects/detail/project-proposal-studio";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import {
  approveApiScopeVersion,
  getApiProjectBaseline,
  getApiScopeVersion,
  listApiScopeVersions,
  requestApiScopeChanges,
  type ContractBaseline,
  type ScopeVersion,
} from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import { formatCurrency, formatDate } from "@/lib/format";
import { useWorkspaceStore } from "@/lib/workspace-store";

const statusLabel: Record<string, string> = {
  pending_client_review: "Awaiting your review",
  changes_requested: "Changes requested",
  revised_resent: "Revised — please re-review",
  approved: "Approved",
  superseded: "Superseded",
};

export function ClientProposalList() {
  const { workspaceId, projects } = useWorkspaceStore();
  const [rows, setRows] = useState<
    { projectId: string; projectName: string; version: ScopeVersion }[]
  >([]);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    if (!isApiDataSource() || !workspaceId) return;
    setLoading(true);
    try {
      const collected: {
        projectId: string;
        projectName: string;
        version: ScopeVersion;
      }[] = [];
      for (const p of projects) {
        try {
          const versions = await listApiScopeVersions(workspaceId, p.id);
          for (const v of versions) {
            if (v.status === "draft") continue;
            collected.push({
              projectId: p.id,
              projectName: p.name,
              version: v,
            });
          }
        } catch {
          /* project may be inaccessible */
        }
      }
      collected.sort((a, b) =>
        (b.version.sentAt || b.version.createdAt).localeCompare(
          a.version.sentAt || a.version.createdAt
        )
      );
      setRows(collected);
    } finally {
      setLoading(false);
    }
  }, [workspaceId, projects]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Proposals"
        description="Review scope, milestones, pricing and timeline. Approve or request changes."
        actions={
          <Button size="sm" variant="outline" disabled={loading} onClick={() => void reload()}>
            Refresh
          </Button>
        }
      />
      <SectionCard title="Your proposals" bodyClassName="p-0">
        <ul className="divide-y divide-border">
          {rows.map(({ projectId, projectName, version }) => (
            <li key={version.id}>
              <Link
                href={`/client/proposals/${version.id}`}
                className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-muted/40"
              >
                <div>
                  <p className="text-sm font-medium">
                    {projectName} · v{version.versionNumber}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatCurrency(version.totalClientPrice, version.currency)}
                    {version.sentAt ? ` · sent ${formatDate(version.sentAt)}` : ""}
                  </p>
                </div>
                <Badge variant="secondary">
                  {statusLabel[version.status] ?? version.status}
                </Badge>
              </Link>
              <span className="sr-only">{projectId}</span>
            </li>
          ))}
          {!loading && rows.length === 0 ? (
            <li className="px-5 py-10 text-center text-sm text-muted-foreground">
              No proposals yet.
            </li>
          ) : null}
        </ul>
      </SectionCard>
    </div>
  );
}

export function ClientProposalDetail({ versionId }: { versionId: string }) {
  const { workspaceId } = useWorkspaceStore();
  const [version, setVersion] = useState<ScopeVersion | null>(null);
  const [baseline, setBaseline] = useState<ContractBaseline | null>(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!workspaceId || !isApiDataSource()) return;
    setLoading(true);
    try {
      const row = await getApiScopeVersion(workspaceId, versionId);
      setVersion(row);
      if (row.status === "approved" && row.projectId) {
        const b = await getApiProjectBaseline(workspaceId, row.projectId).catch(
          () => null
        );
        setBaseline(b);
      } else {
        setBaseline(null);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load proposal");
      setVersion(null);
      setBaseline(null);
    } finally {
      setLoading(false);
    }
  }, [workspaceId, versionId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const canDecide =
    version?.status === "pending_client_review" ||
    version?.status === "revised_resent";

  async function approve() {
    if (!workspaceId || !version) return;
    setBusy(true);
    try {
      const next = await approveApiScopeVersion(workspaceId, version.id, comment);
      setVersion(next);
      toast.success("Proposal approved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Approval failed");
    } finally {
      setBusy(false);
    }
  }

  async function requestChanges() {
    if (!workspaceId || !version) return;
    if (!comment.trim()) {
      toast.error("Add a comment describing the changes you need");
      return;
    }
    setBusy(true);
    try {
      const next = await requestApiScopeChanges(
        workspaceId,
        version.id,
        comment.trim()
      );
      setVersion(next);
      toast.success("Change request sent to your agency");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading proposal…</p>;
  }
  if (!version) {
    return (
      <div className="rounded-xl border border-dashed border-border px-6 py-16 text-center">
        <p className="font-semibold">Proposal unavailable</p>
        <Button className="mt-4" render={<Link href="/client/proposals" />} nativeButton={false}>
          Back to proposals
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={version.title}
        description={`Version ${version.versionNumber} · ${statusLabel[version.status] ?? version.status}`}
        actions={
          <Button
            size="sm"
            variant="outline"
            render={<Link href="/client/proposals" />}
            nativeButton={false}
          >
            All proposals
          </Button>
        }
      />

      {version.approval?.decision === "approved" ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm">
          Approved on {formatDate(version.approval.decidedAt)}. An immutable
          contract baseline was locked. Your agency will complete onboarding before
          production planning — the production plan was not auto-activated.
        </p>
      ) : null}

      {baseline ? (
        <SectionCard title="Approved contract baseline">
          <div className="space-y-2 text-sm">
            <p>
              Baseline v{baseline.baselineNumber} · locked{" "}
              {formatDate(baseline.approvedAt)} ·{" "}
              {formatCurrency(baseline.totalClientPrice, baseline.currency)}
            </p>
            <p className="text-muted-foreground">
              Read-only contractual terms. Scope version{" "}
              {String(baseline.snapshot.versionNumber ?? "")} — internal planning
              does not change this snapshot.
            </p>
            {Array.isArray(baseline.snapshot.milestones) ? (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
                {(
                  baseline.snapshot.milestones as {
                    title?: string;
                    clientPrice?: number;
                  }[]
                ).map((m, i) => (
                  <li key={i}>
                    {m.title || `Milestone ${i + 1}`}
                    {typeof m.clientPrice === "number"
                      ? ` · ${formatCurrency(m.clientPrice, baseline.currency)}`
                      : ""}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </SectionCard>
      ) : null}

      <SectionCard title="Proposal details">
        <ProposalPreview version={version} />
      </SectionCard>

      {canDecide ? (
        <SectionCard title="Your decision">
          <div className="flex max-w-xl flex-col gap-3">
            <Textarea
              rows={4}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Optional approval note, or required comment when requesting changes"
            />
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy} onClick={() => void approve()}>
                Approve proposal
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => void requestChanges()}
              >
                Request changes
              </Button>
            </div>
          </div>
        </SectionCard>
      ) : null}
    </div>
  );
}
