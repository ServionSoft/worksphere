import type { Metadata } from "next";
import { ClientProposalList } from "@/components/client/client-proposal-review";

export const metadata: Metadata = { title: "Proposals" };

export default function ClientProposalsPage() {
  return <ClientProposalList />;
}
