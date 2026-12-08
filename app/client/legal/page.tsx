import { RequireSession } from "@/components/auth/auth-guard";
import type { Metadata } from "next";
import { ClientLegalPage } from "@/components/client/client-legal-page";

export const metadata: Metadata = { title: "Legal" };

export default function Page() {
  return (
    <RequireSession>
      <ClientLegalPage />
    </RequireSession>
  );
}
