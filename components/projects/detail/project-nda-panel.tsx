"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { SectionCard } from "@/components/shared/section-card";
import {
  createApiLegalDocument,
  listApiProjectLegalDocuments,
  sendApiLegalDocument,
  voidApiLegalDocument,
  type LegalDocument,
} from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import { formatDate } from "@/lib/format";
import type { Project } from "@/lib/types";
import { useWorkspaceStore } from "@/lib/workspace-store";

const DEFAULT_BODY = `NON-DISCLOSURE AGREEMENT (NDA)

The parties agree to keep confidential all non-public project information, including business plans, customer data, credentials, designs, pricing, and source materials shared for this engagement.

Confidential information may be used only for this project and shared only with people who need it under equivalent confidentiality duties.

This NDA remains in force for three (3) years from signature (longer for trade secrets). Accepting in WorkSphere records the Client's agreement to these terms for project onboarding.`;

function statusBadge(status: string) {
  switch (status) {
    case "signed":
      return <Badge variant="secondary">Signed</Badge>;
    case "pending_client":
      return <Badge>Pending client</Badge>;
    case "void":
      return <Badge variant="outline">Void</Badge>;
    default:
      return <Badge variant="outline">Draft</Badge>;
  }
}

export function ProjectNdaPanel({ project }: { project: Project }) {
  const { workspace, workspaceId } = useWorkspaceStore();
  const [docs, setDocs] = useState<LegalDocument[]>([]);
  const [busy, setBusy] = useState(false);
  const [draftTitle, setDraftTitle] = useState(
    `NDA — ${project.name}`
  );
  const [draftBody, setDraftBody] = useState(DEFAULT_BODY);

  const reload = useCallback(async () => {
    if (!isApiDataSource() || !workspaceId) return;
    try {
      const rows = await listApiProjectLegalDocuments(workspaceId, project.id);
      setDocs(rows);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load NDA");
    }
  }, [workspaceId, project.id]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function createAndSend() {
    if (!workspaceId) return;
    setBusy(true);
    try {
      const agency = workspace?.name || "Agency";
      const body = draftBody.includes("NON-DISCLOSURE")
        ? draftBody
            .replace(/The parties agree/, `${agency} and the Client agree`)
        : draftBody;
      await createApiLegalDocument(workspaceId, project.id, {
        docType: "nda",
        title: draftTitle.trim() || `NDA — ${project.name}`,
        bodyText: body,
        sendNow: true,
      });
      toast.success("NDA sent to client");
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create NDA");
    } finally {
      setBusy(false);
    }
  }

  async function send(doc: LegalDocument) {
    if (!workspaceId) return;
    setBusy(true);
    try {
      await sendApiLegalDocument(workspaceId, doc.id);
      toast.success("NDA sent");
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Send failed");
    } finally {
      setBusy(false);
    }
  }

  async function voidDoc(doc: LegalDocument) {
    if (!workspaceId) return;
    if (!window.confirm("Void this NDA?")) return;
    setBusy(true);
    try {
      await voidApiLegalDocument(workspaceId, doc.id, "Superseded / voided by admin");
      toast.message("NDA voided");
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Void failed");
    } finally {
      setBusy(false);
    }
  }

  if (!isApiDataSource()) {
    return (
      <SectionCard title="Client NDA">
        <p className="text-sm text-muted-foreground">Requires API mode.</p>
      </SectionCard>
    );
  }

  const active =
    docs.find((d) => d.status === "signed") ||
    docs.find((d) => d.status === "pending_client") ||
    docs.find((d) => d.status === "draft") ||
    null;

  return (
    <SectionCard
      title="Client NDA"
      description="Legal confidentiality package. Unsigned NDA blocks production-ready onboarding."
      action={
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void reload()}>
          Refresh
        </Button>
      }
    >
      {active ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium">{active.title}</p>
            {statusBadge(active.status)}
          </div>
          {active.status === "signed" ? (
            <p className="text-sm text-muted-foreground">
              Signed {active.signedAt ? formatDate(active.signedAt) : ""} by{" "}
              {active.signerName || "client"}
              {active.signerEmail ? ` (${active.signerEmail})` : ""}
            </p>
          ) : active.status === "pending_client" ? (
            <p className="text-sm text-muted-foreground">
              Waiting for client signature
              {active.sentAt ? ` · sent ${formatDate(active.sentAt)}` : ""}.
              Client portal → Legal.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={busy} onClick={() => void send(active)}>
                Send to client
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void voidDoc(active)}
              >
                Void
              </Button>
            </div>
          )}
          <details className="rounded-md border border-border bg-muted/20 px-3 py-2">
            <summary className="cursor-pointer text-sm font-medium">
              View NDA text
            </summary>
            <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap text-xs leading-5 text-muted-foreground">
              {active.bodyText}
            </pre>
          </details>
          {active.status === "signed" || active.status === "void" ? (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void createAndSend()}
            >
              Create new NDA
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            No NDA yet. Create and send one so the client can accept before
            kickoff.
          </p>
          <label className="grid gap-1 text-sm">
            <span className="text-muted-foreground">Title</span>
            <input
              className="h-9 rounded-md border border-border bg-background px-3 text-sm"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="text-muted-foreground">NDA body</span>
            <Textarea
              className="min-h-40 font-mono text-xs"
              value={draftBody}
              onChange={(e) => setDraftBody(e.target.value)}
            />
          </label>
          <Button size="sm" disabled={busy} onClick={() => void createAndSend()}>
            Create &amp; send NDA
          </Button>
        </div>
      )}

      {docs.length > 1 ? (
        <ul className="mt-4 space-y-1 border-t border-border pt-3 text-xs text-muted-foreground">
          {docs.map((d) => (
            <li key={d.id} className="flex flex-wrap gap-2">
              <span>{d.title}</span>
              {statusBadge(d.status)}
            </li>
          ))}
        </ul>
      ) : null}
    </SectionCard>
  );
}
