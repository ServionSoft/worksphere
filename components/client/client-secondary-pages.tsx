"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MessagingInbox } from "@/components/messaging/messaging-inbox";
import { NotificationCentre } from "@/components/notifications/notification-centre";
import { NotificationPreferencesPanel } from "@/components/notifications/notification-preferences-panel";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { useRequiredAuth } from "@/lib/auth-store";
import {
  createApiInvoiceCheckout,
  listApiInvoices,
  listApiWorkspaces,
} from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import { formatCurrency, formatDate, formatShortDate } from "@/lib/format";
import { demoId } from "@/lib/demo-clock";
import type { Invoice } from "@/lib/portal-types";
import {
  clientDocuments,
  clientProjects,
  linkedClientIds,
} from "@/lib/portal-selectors";
import { useWorkspaceStore } from "@/lib/workspace-store";
import { toast } from "sonner";

export { ClientDocumentsPanel as ClientDocumentsPage } from "@/components/client/client-documents-panel";

export function ClientMessagesPage() {
  return <MessagingInbox portal="client" />;
}

export function ClientBillingPage() {
  const { user } = useRequiredAuth();
  const searchParams = useSearchParams();
  const highlightId = searchParams.get("invoiceId");
  const cancelled = searchParams.get("cancelled");
  const {
    invoices: storeInvoices,
    updateInvoice,
    workspaceId,
    setWorkspaceId,
    workspaces,
    workspace,
  } = useWorkspaceStore();
  const [filter, setFilter] = useState<"all" | "outstanding" | "paid">("all");
  const [payingId, setPayingId] = useState<string | null>(null);
  const [remoteInvoices, setRemoteInvoices] = useState<Invoice[] | null>(null);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [workspaceLabels, setWorkspaceLabels] = useState<
    Record<string, string>
  >({});
  const apiMode = isApiDataSource();
  const clientIds = linkedClientIds(user);

  const reloadRemoteInvoices = useCallback(async () => {
    if (!apiMode) return;
    setLoadingRemote(true);
    try {
      let directory = workspaces;
      try {
        const remoteDir = await listApiWorkspaces();
        if (remoteDir.length > 0) directory = remoteDir;
      } catch {
        /* fall back to store directory */
      }
      const labels: Record<string, string> = {};
      for (const w of directory) {
        if (w.id) labels[w.id] = w.name;
      }
      setWorkspaceLabels(labels);

      const ids = [
        ...new Set(
          [...directory.map((w) => w.id), workspaceId].filter(Boolean)
        ),
      ];
      if (ids.length === 0) {
        setRemoteInvoices([]);
        return;
      }
      const batches = await Promise.all(
        ids.map(async (wsId) => {
          try {
            const rows = await listApiInvoices(wsId);
            return rows.map((row) => ({
              ...row,
              workspaceId: row.workspaceId || wsId,
            }));
          } catch {
            return [] as Invoice[];
          }
        })
      );
      const byId = new Map<string, Invoice>();
      for (const row of batches.flat()) {
        if (row?.id) byId.set(row.id, row);
      }
      setRemoteInvoices([...byId.values()]);
    } finally {
      setLoadingRemote(false);
    }
  }, [apiMode, workspaces, workspaceId]);

  useEffect(() => {
    void reloadRemoteInvoices();
  }, [reloadRemoteInvoices]);

  const sourceInvoices = apiMode
    ? (remoteInvoices ?? storeInvoices)
    : storeInvoices;

  const mine = useMemo(() => {
    const filtered =
      clientIds.length > 0
        ? sourceInvoices.filter((i) => clientIds.includes(i.clientId))
        : sourceInvoices;
    return [...filtered].sort((a, b) => {
      const aTime = Date.parse(a.issuedAt || "") || 0;
      const bTime = Date.parse(b.issuedAt || "") || 0;
      return bTime - aTime;
    });
  }, [sourceInvoices, clientIds]);

  const outstandingInvoices = mine.filter(
    (i) =>
      i.status === "sent" || i.status === "overdue" || i.status === "partial"
  );
  const outstanding = outstandingInvoices.reduce(
    (sum, i) =>
      sum + (i.amountDue ?? Math.max(0, i.amount - (i.amountPaid ?? 0))),
    0
  );
  const paidInvoices = mine.filter((i) => i.status === "paid");
  const visible =
    filter === "outstanding"
      ? outstandingInvoices
      : filter === "paid"
        ? paidInvoices
        : mine;

  const workspaceNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const w of workspaces) map.set(w.id, w.name);
    for (const [id, name] of Object.entries(workspaceLabels)) {
      map.set(id, name);
    }
    return map;
  }, [workspaces, workspaceLabels]);

  async function payNow(invoice: Invoice) {
    if (!apiMode) {
      updateInvoice(invoice.id, { status: "paid" });
      toast.success("Payment recorded", {
        description: "Demo mode — no Stripe charge.",
      });
      return;
    }
    const checkoutWs = invoice.workspaceId || workspaceId;
    if (!checkoutWs) {
      toast.error("No workspace selected");
      return;
    }
    setPayingId(invoice.id);
    try {
      const session = await createApiInvoiceCheckout(checkoutWs, invoice.id);
      if (!session.url) throw new Error("Checkout URL missing");
      window.location.href = session.url;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Checkout failed";
      toast.error("Unable to start Stripe Checkout", { description: message });
      setPayingId(null);
    }
  }

  async function refresh() {
    if (apiMode) {
      await reloadRemoteInvoices();
      if (workspaceId) setWorkspaceId(workspaceId);
      return;
    }
    setWorkspaceId(workspaceId);
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Billing"
        description={
          apiMode
            ? `Invoices across your linked workspaces${
                workspace?.name ? ` · viewing ${workspace.name}` : ""
              }. Pay remaining balances via Stripe Checkout.`
            : "View invoices and pay remaining balances securely via Stripe Checkout."
        }
        actions={
          apiMode ? (
            <Button
              size="sm"
              variant="outline"
              disabled={loadingRemote}
              onClick={() => void refresh()}
            >
              {loadingRemote ? "Refreshing…" : "Refresh"}
            </Button>
          ) : null
        }
      />
      {cancelled ? (
        <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          Checkout was cancelled. No payment was recorded.
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Outstanding" value={formatCurrency(outstanding)} />
        <Stat label="Paid invoices" value={String(paidInvoices.length)} />
        <Stat label="Total invoices" value={String(mine.length)} />
      </div>
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["all", "All"],
            ["outstanding", "Outstanding"],
            ["paid", "Paid"],
          ] as const
        ).map(([value, label]) => (
          <Button
            key={value}
            size="sm"
            variant={filter === value ? "secondary" : "outline"}
            onClick={() => setFilter(value)}
          >
            {label}
          </Button>
        ))}
      </div>
      <SectionCard title="Invoices" bodyClassName="p-0">
        <ul className="divide-y divide-border">
          {visible.map((inv) => {
            const canPay =
              inv.status === "sent" ||
              inv.status === "overdue" ||
              inv.status === "partial";
            const due =
              inv.amountDue ??
              Math.max(0, inv.amount - (inv.amountPaid ?? 0));
            const highlighted = highlightId === inv.id;
            const wsLabel =
              inv.workspaceId && workspaceNameById.get(inv.workspaceId);
            return (
              <li
                key={inv.id}
                className={`flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between ${
                  highlighted ? "bg-primary/5" : ""
                }`}
              >
                <div>
                  <p className="text-sm font-medium">
                    {inv.number} · {inv.projectName || "Project"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {wsLabel ? `${wsLabel} · ` : ""}
                    {inv.milestoneTitle ? `${inv.milestoneTitle} · ` : ""}
                    Issued {formatDate(inv.issuedAt)} · Due{" "}
                    {formatDate(inv.dueAt)} · {inv.status}
                    {inv.amountPaid
                      ? ` · paid ${formatCurrency(inv.amountPaid, inv.currency)}`
                      : ""}
                    {inv.paidAt ? ` · settled ${formatDate(inv.paidAt)}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="text-sm font-semibold tabular-nums">
                      {formatCurrency(inv.amount, inv.currency)}
                    </p>
                    {canPay ? (
                      <p className="text-xs text-muted-foreground tabular-nums">
                        Due {formatCurrency(due, inv.currency)}
                      </p>
                    ) : null}
                  </div>
                  {canPay ? (
                    <Button
                      size="sm"
                      disabled={payingId === inv.id}
                      onClick={() => void payNow(inv)}
                    >
                      {payingId === inv.id ? "Redirecting…" : "Pay Now"}
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
          {visible.length === 0 ? (
            <li className="px-5 py-10 text-center text-sm text-muted-foreground">
              {loadingRemote
                ? "Loading invoices…"
                : "No invoices yet. If your admin just issued one, hit Refresh — billing includes every workspace linked to your account."}
            </li>
          ) : null}
        </ul>
      </SectionCard>
    </div>
  );
}

export function ClientNotificationsPage() {
  return (
    <NotificationCentre portal="client" settingsHref="/client/settings" />
  );
}

export function ClientSettingsPage() {
  const { user } = useRequiredAuth();
  const [displayName, setDisplayName] = useLocalStorage(
    "worksphere.client.displayName",
    user.name
  );

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Settings"
        description="Profile and notification delivery preferences."
      />
      <SectionCard title="Profile">
        <div className="flex max-w-md flex-col gap-3">
          <label className="text-xs font-medium">Display name</label>
          <Input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
          <label className="text-xs font-medium">Email</label>
          <Input value={user.email} disabled />
          <Button
            className="w-fit"
            onClick={() => {
              setDisplayName(displayName.trim() || user.name);
              toast.success("Display name saved for this browser");
            }}
          >
            Save display name
          </Button>
        </div>
      </SectionCard>
      <NotificationPreferencesPanel />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-semibold">{value}</p>
    </div>
  );
}
