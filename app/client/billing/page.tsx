import { Suspense } from "react";
import type { Metadata } from "next";
import { RequireSession } from "@/components/auth/auth-guard";
import { ClientBillingPage } from "@/components/client/client-secondary-pages";
import { ShellFallback } from "@/components/layout/shell-fallback";

export const metadata: Metadata = { title: "Billing" };

export default function Page() {
  return (
    <RequireSession>
      <Suspense fallback={<ShellFallback />}>
        <ClientBillingPage />
      </Suspense>
    </RequireSession>
  );
}
