import { RequireSession } from "@/components/auth/auth-guard";
import type { Metadata } from "next";
import { DeveloperDocumentsPanel } from "@/components/developer/developer-documents-panel";

export const metadata: Metadata = { title: "Documents" };

export default function Page() {
  return (
    <RequireSession>
      <DeveloperDocumentsPanel />
    </RequireSession>
  );
}
