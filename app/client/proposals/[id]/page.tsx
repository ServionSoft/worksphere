"use client";

import { useParams } from "next/navigation";
import { ClientProposalDetail } from "@/components/client/client-proposal-review";

export default function ClientProposalDetailPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";
  if (!id) {
    return (
      <p className="p-6 text-sm text-muted-foreground">Loading proposal…</p>
    );
  }
  return <ClientProposalDetail versionId={id} />;
}
