"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createApiInvoice } from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import { useWorkspaceStore } from "@/lib/workspace-store";
import { toast } from "sonner";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preset?: {
    clientId?: string;
    projectId?: string;
    milestoneId?: string;
    milestoneTitle?: string;
    amount?: number;
    currency?: string;
  };
};

export function IssueInvoiceDialog({ open, onOpenChange, preset }: Props) {
  const { clients, projects, milestones, workspaceId, setWorkspaceId, addInvoice } =
    useWorkspaceStore();
  const apiMode = isApiDataSource();
  const [clientId, setClientId] = useState(preset?.clientId || "");
  const [projectId, setProjectId] = useState(preset?.projectId || "");
  const [milestoneId, setMilestoneId] = useState(preset?.milestoneId || "");
  const [description, setDescription] = useState(
    preset?.milestoneTitle
      ? `Milestone: ${preset.milestoneTitle}`
      : "Professional services"
  );
  const [amount, setAmount] = useState(String(preset?.amount ?? ""));
  const [currency, setCurrency] = useState(preset?.currency || "USD");
  const [paymentTerms, setPaymentTerms] = useState("Net 14");
  const [dueInDays, setDueInDays] = useState("14");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setClientId(preset?.clientId || "");
    setProjectId(preset?.projectId || "");
    setMilestoneId(preset?.milestoneId || "");
    setDescription(
      preset?.milestoneTitle
        ? `Milestone: ${preset.milestoneTitle}`
        : "Professional services"
    );
    setAmount(String(preset?.amount ?? ""));
    setCurrency(preset?.currency || "USD");
  }, [open, preset]);

  const projectMilestones = useMemo(
    () => milestones.filter((m) => !projectId || m.projectId === projectId),
    [milestones, projectId]
  );

  const project = projects.find((p) => p.id === projectId);
  const resolvedClientId = clientId || project?.clientId || clients[0]?.id || "";

  async function submit(saveAs: "draft" | "send") {
    const unitAmount = Number(amount);
    if (!resolvedClientId) {
      toast.error("Select a client");
      return;
    }
    if (!Number.isFinite(unitAmount) || unitAmount <= 0) {
      toast.error("Enter a valid amount");
      return;
    }
    setBusy(true);
    try {
      const due = new Date();
      due.setUTCDate(due.getUTCDate() + (Number(dueInDays) || 14));
      const body = {
        clientId: resolvedClientId,
        projectId: projectId || undefined,
        amount: unitAmount,
        currency: currency || "USD",
        dueAt: due.toISOString(),
        milestoneTitle: preset?.milestoneTitle,
        paymentTerms,
        saveAs,
        items: [
          {
            description: description.trim() || "Services",
            quantity: 1,
            unitAmount,
            amount: unitAmount,
            milestoneId: milestoneId || undefined,
          },
        ],
      };
      if (apiMode && workspaceId) {
        const remote = await createApiInvoice(workspaceId, body);
        toast.success(
          saveAs === "send" ? "Invoice sent to client" : "Draft invoice saved",
          { description: remote.number }
        );
        setWorkspaceId(workspaceId);
      } else {
        addInvoice({
          id: `inv-${Date.now()}`,
          clientId: resolvedClientId,
          projectId: projectId || "",
          projectName: project?.name || "",
          number: `DRAFT-${Date.now()}`,
          amount: unitAmount,
          currency: currency || "USD",
          status: saveAs === "send" ? "sent" : "draft",
          issuedAt: new Date().toISOString(),
          dueAt: due.toISOString(),
          milestoneTitle: preset?.milestoneTitle,
          paymentTerms,
        });
        toast.success("Invoice created (demo)");
      }
      onOpenChange(false);
    } catch (err) {
      toast.error("Could not create invoice", {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Issue invoice</DialogTitle>
          <DialogDescription>
            Create a draft or send to the client. Stripe Checkout charges the
            remaining balance after send — nothing is charged on create.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <label className="grid gap-1 text-xs font-medium">
            Client
            <select
              className="h-9 rounded-md border border-border bg-background px-2 text-sm"
              value={resolvedClientId}
              onChange={(e) => setClientId(e.target.value)}
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-medium">
            Project
            <select
              className="h-9 rounded-md border border-border bg-background px-2 text-sm"
              value={projectId}
              onChange={(e) => {
                setProjectId(e.target.value);
                setMilestoneId("");
              }}
            >
              <option value="">None</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-medium">
            Milestone (optional — one per invoice in V1)
            <select
              className="h-9 rounded-md border border-border bg-background px-2 text-sm"
              value={milestoneId}
              onChange={(e) => {
                const id = e.target.value;
                setMilestoneId(id);
                const m = projectMilestones.find((x) => x.id === id);
                if (m) {
                  setDescription(`Milestone: ${m.title}`);
                  if (m.clientPrice != null) setAmount(String(m.clientPrice));
                }
              }}
            >
              <option value="">None</option>
              {projectMilestones.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                  {m.clientPrice != null ? ` (${m.clientPrice})` : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-medium">
            Line description
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1 text-xs font-medium">
              Amount
              <Input
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                inputMode="decimal"
              />
            </label>
            <label className="grid gap-1 text-xs font-medium">
              Currency
              <Input
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                maxLength={3}
              />
            </label>
            <label className="grid gap-1 text-xs font-medium">
              Due in days
              <Input
                value={dueInDays}
                onChange={(e) => setDueInDays(e.target.value)}
                inputMode="numeric"
              />
            </label>
          </div>
          <label className="grid gap-1 text-xs font-medium">
            Payment terms
            <Textarea
              value={paymentTerms}
              onChange={(e) => setPaymentTerms(e.target.value)}
              rows={2}
            />
          </label>
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void submit("draft")}
          >
            Save draft
          </Button>
          <Button disabled={busy} onClick={() => void submit("send")}>
            Send to client
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
