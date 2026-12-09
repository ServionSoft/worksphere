"use client";

import { useParams } from "next/navigation";
import { ClientManagedDocumentReview } from "@/components/client/client-managed-document-review";

export default function ClientManagedDocumentPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";
  if (!id) {
    return (
      <p className="p-6 text-sm text-muted-foreground">Loading document...</p>
    );
  }
  return <ClientManagedDocumentReview documentId={id} />;
}
