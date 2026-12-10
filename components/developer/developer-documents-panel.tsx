"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { ApiError } from "@/lib/api/client";
import {
  downloadApiManagedDocumentVersionPdf,
  listApiDeveloperManagedDocuments,
  type DeveloperManagedDocumentSummary,
} from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import { formatShortDate } from "@/lib/format";
import { useWorkspaceStore } from "@/lib/workspace-store";
import { toast } from "sonner";

/** Developer-visible technical managed documents only - no commercial/legal rows. */
export function DeveloperDocumentsPanel() {
  const { workspace } = useWorkspaceStore();
  const [rows, setRows] = useState<DeveloperManagedDocumentSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!isApiDataSource() || !workspace.id) {
      setRows([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void listApiDeveloperManagedDocuments(workspace.id)
      .then((data) => {
        if (!cancelled) setRows(data);
      })
      .catch((err) => {
        if (!cancelled) {
          toast.error(
            err instanceof ApiError ? err.message : "Could not load documents"
          );
          setRows([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [workspace.id]);

  async function downloadPdf(doc: DeveloperManagedDocumentSummary) {
    if (!workspace.id || !doc.pdfDocumentId) {
      toast.error("No PDF available for this version");
      return;
    }
    setBusyId(doc.id);
    try {
      const pdf = await downloadApiManagedDocumentVersionPdf(
        workspace.id,
        doc.id,
        doc.versionId
      );
      if (pdf.url) {
        window.open(pdf.url, "_blank", "noopener,noreferrer");
      } else {
        toast.error("Download URL unavailable");
      }
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Download failed"
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Technical documents"
        description="Developer-visible specs and plans for projects you are assigned to."
      />

      <SectionCard title="Authorized documents" bodyClassName="p-0">
        <ul className="divide-y divide-border">
          {loading ? (
            <li className="px-5 py-8 text-center text-sm text-muted-foreground">
              Loading documents...
            </li>
          ) : rows.length === 0 ? (
            <li className="px-5 py-8 text-center text-sm text-muted-foreground">
              No developer-visible technical documents yet.
            </li>
          ) : (
            rows.map((doc) => (
              <li
                key={doc.id}
                className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium">{doc.title}</p>
                    <Badge variant="outline">{doc.typeCode.replace(/_/g, " ")}</Badge>
                    <Badge variant="secondary">{doc.status}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {doc.projectName} - v{doc.versionNumber} - updated{" "}
                    {formatShortDate(doc.updatedAt)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!doc.pdfDocumentId || busyId === doc.id}
                  onClick={() => void downloadPdf(doc)}
                >
                  {busyId === doc.id ? "Opening..." : "Download PDF"}
                </Button>
              </li>
            ))
          )}
        </ul>
      </SectionCard>
    </div>
  );
}
