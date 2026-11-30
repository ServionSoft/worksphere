"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import {
  getApiCheckoutSessionStatus,
  getApiInvoice,
} from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import { formatCurrency } from "@/lib/format";
import type { Invoice } from "@/lib/portal-types";
import { useWorkspaceStore } from "@/lib/workspace-store";
import { ShellFallback } from "@/components/layout/shell-fallback";

function BillingResultInner() {
  const params = useSearchParams();
  const sessionId = params.get("session_id");
  const invoiceIdParam = params.get("invoiceId");
  const { workspaceId, setWorkspaceId } = useWorkspaceStore();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [sessionStatus, setSessionStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!isApiDataSource() || !workspaceId) {
        setLoading(false);
        setError(
          isApiDataSource()
            ? "Workspace not ready"
            : "Stripe result page requires API mode"
        );
        return;
      }
      try {
        let invoiceId = invoiceIdParam;
        if (sessionId) {
          const session = await getApiCheckoutSessionStatus(
            workspaceId,
            sessionId
          );
          if (cancelled) return;
          setSessionStatus(session.paymentStatus);
          invoiceId = session.invoiceId || invoiceId;
        }
        if (invoiceId) {
          // Give webhook a moment, then refresh invoice from server
          await new Promise((r) => setTimeout(r, 1200));
          if (cancelled) return;
          const inv = await getApiInvoice(workspaceId, invoiceId);
          if (cancelled) return;
          setInvoice(inv);
          setWorkspaceId(workspaceId);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load result");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [workspaceId, sessionId, invoiceIdParam, setWorkspaceId]);

  const paid = invoice?.status === "paid";
  const partial = invoice?.status === "partial";

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Payment result"
        description="Status is confirmed from the server after Stripe Checkout — not from this page alone."
      />
      <SectionCard title="Status">
        {loading ? (
          <p className="text-sm text-muted-foreground">Checking payment…</p>
        ) : error ? (
          <p className="text-sm text-destructive">{error}</p>
        ) : (
          <div className="space-y-2 text-sm">
            {sessionStatus ? (
              <p>
                Stripe session:{" "}
                <span className="font-medium">{sessionStatus}</span>
              </p>
            ) : null}
            {invoice ? (
              <>
                <p>
                  Invoice <span className="font-medium">{invoice.number}</span> —{" "}
                  <span className="capitalize">{invoice.status}</span>
                </p>
                <p className="text-muted-foreground">
                  Total {formatCurrency(invoice.amount, invoice.currency)}
                  {invoice.amountPaid != null
                    ? ` · Paid ${formatCurrency(invoice.amountPaid, invoice.currency)}`
                    : ""}
                  {invoice.amountDue != null && invoice.amountDue > 0
                    ? ` · Remaining ${formatCurrency(invoice.amountDue, invoice.currency)}`
                    : ""}
                </p>
                {paid ? (
                  <p className="text-emerald-700 dark:text-emerald-400">
                    Payment verified. Thank you.
                  </p>
                ) : partial ? (
                  <p>
                    Partial payment recorded. You can pay the remaining balance
                    from Billing.
                  </p>
                ) : (
                  <p className="text-muted-foreground">
                    If you just paid, status may take a few seconds to update via
                    webhook. Use Refresh on Billing.
                  </p>
                )}
              </>
            ) : (
              <p className="text-muted-foreground">
                No invoice details yet. Return to Billing to confirm status.
              </p>
            )}
          </div>
        )}
        <div className="mt-4">
          <Button render={<Link href="/client/billing" />} nativeButton={false}>
            Back to billing
          </Button>
        </div>
      </SectionCard>
    </div>
  );
}

export default function ClientBillingResultPage() {
  return (
    <Suspense fallback={<ShellFallback />}>
      <BillingResultInner />
    </Suspense>
  );
}
