import type { Metadata } from "next";
import { ClientProposalDetail } from "@/components/client/client-proposal-review";

export const metadata: Metadata = { title: "Proposal review" };

export default async function ClientProposalDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ClientProposalDetail versionId={id} />;
}
