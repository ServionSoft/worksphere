"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { SectionCard } from "@/components/shared/section-card";
import {
  acceptApiLegalDocument,
  listApiWorkspaceLegalDocuments,
  type LegalDocument,
} from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import { formatDate } from "@/lib/format";
import { useWorkspaceStore } from "@/lib/workspace-store";

export function ClientLegalPage() {
  const { workspaceId } = useWorkspaceStore();
  const [docs, setDocs] = useState<LegalDocument[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (!isApiDataSource() || !workspaceId) return;
    try {
      const rows = await listApiWorkspaceLegalDocuments(workspaceId);
      const visible = rows.filter((d) =>
        ["pending_client", "signed"].includes(d.status)
      );
      setDocs(visible);
      setSelectedId((prev) => {
        if (prev && visible.some((d) => d.id === prev)) return prev;
        return (
          visible.find((d) => d.status === "pending_client")?.id ||
          visible[0]?.id ||
          null
        );
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load legal docs");
    }
  }, [workspaceId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const selected = docs.find((d) => d.id === selectedId) ?? null;

  async function accept() {
    if (!workspaceId || !selected || !agreed) return;
    setBusy(true);
    try {
      await acceptApiLegalDocument(workspaceId, selected.id, {
        accepted: true,
        note: "Accepted via client portal",
      });
      toast.success("NDA signed");
      setAgreed(false);
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not sign NDA");
    } finally {
      setBusy(false);
    }
  }

  if (!isApiDataSource()) {
    return (
      <SectionCard title="Legal">
        <p className="text-sm text-muted-foreground">Requires API mode.</p>
      </SectionCard>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-4 sm:p-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Legal</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Review and sign confidentiality agreements (NDA) for your projects.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(220px,280px)_1fr]">
        <SectionCard title="Documents" bodyClassName="p-0">
          {docs.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
              No legal documents yet.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {docs.map((d) => (
                <li key={d.id}>
                  <button
                    type="button"
                    className={`flex w-full flex-col gap-1 px-4 py-3 text-left hover:bg-muted/40 ${
                      selected?.id === d.id ? "bg-muted/50" : ""
                    }`}
                    onClick={() => {
                      setSelectedId(d.id);
                      setAgreed(false);
                    }}
                  >
                    <span className="text-sm font-medium">{d.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {d.projectName || "Project"}
                    </span>
                    <Badge
                      variant={d.status === "signed" ? "secondary" : "outline"}
                      className="w-fit capitalize"
                    >
                      {d.status.replace(/_/g, " ")}
                    </Badge>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        {!selected ? (
          <SectionCard title="Select a document">
            <p className="text-sm text-muted-foreground">
              Choose an NDA on the left to read and sign.
            </p>
          </SectionCard>
        ) : (
          <SectionCard
            title={selected.title}
            description={
              selected.status === "signed"
                ? `Signed ${selected.signedAt ? formatDate(selected.signedAt) : ""}`
                : "Read carefully, then confirm acceptance"
            }
          >
            <pre className="max-h-[28rem] overflow-auto whitespace-pre-wrap rounded-md border border-border bg-muted/20 p-3 text-xs leading-5">
              {selected.bodyText}
            </pre>

            {selected.status === "pending_client" ? (
              <div className="mt-4 space-y-3">
                <label className="flex items-start gap-2 text-sm">
                  <Checkbox
                    checked={agreed}
                    onCheckedChange={(v) => setAgreed(Boolean(v))}
                    disabled={busy}
                  />
                  <span>
                    I am authorized to bind the client and I agree to this NDA.
                  </span>
                </label>
                <Button
                  size="sm"
                  disabled={busy || !agreed}
                  onClick={() => void accept()}
                >
                  Accept &amp; sign NDA
                </Button>
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">
                Signed by {selected.signerName || "client"}
                {selected.signerEmail ? ` · ${selected.signerEmail}` : ""}
              </p>
            )}
          </SectionCard>
        )}
      </div>
    </div>
  );
}
