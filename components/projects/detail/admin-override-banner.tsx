"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useRequiredAuth } from "@/lib/auth-store";
import {
  getApiProjectAdminOverride,
  postApiProjectAdminOverride,
  type ProjectAdminOverrideState,
} from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import { useWorkspaceStore } from "@/lib/workspace-store";
import { cn } from "@/lib/utils";

function canAuthorizeOverride(role: string | undefined) {
  return (
    role === "tenant_admin" ||
    role === "project_manager" ||
    role === "super_admin"
  );
}

export function AdminOverrideStatusBadge({
  className,
}: {
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "border-amber-300 bg-amber-50 text-amber-950",
        className
      )}
    >
      Admin Override - Client Approval Pending
    </Badge>
  );
}

/**
 * Staff-only controls to start production planning without client baseline /
 * onboarding. Clients and developers never see this.
 */
export function AdminOverrideBanner({
  projectId,
  className,
  onAuthorized,
}: {
  projectId: string;
  className?: string;
  onAuthorized?: () => void;
}) {
  const { user } = useRequiredAuth();
  const { workspaceId } = useWorkspaceStore();
  const [state, setState] = useState<ProjectAdminOverrideState | null>(null);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const allowed = canAuthorizeOverride(user.role);

  const reload = useCallback(async () => {
    if (!isApiDataSource() || !workspaceId || !allowed) {
      setState(null);
      return;
    }
    try {
      const next = await getApiProjectAdminOverride(workspaceId, projectId);
      setState(next);
    } catch {
      // Endpoint is staff-only; soft-fail so clients/devs never see errors.
      setState(null);
    }
  }, [workspaceId, projectId, allowed]);

  useEffect(() => {
    void reload();
  }, [reload]);

  if (!allowed || !isApiDataSource() || !workspaceId) return null;
  if (!state) return null;

  const overrideActive = Boolean(state.override?.active);
  const needsOverride =
    !state.productionAuthorized && state.clientApprovalPending;

  if (!overrideActive && !needsOverride) return null;

  async function confirm() {
    if (!workspaceId) return;
    const trimmed = reason.trim();
    if (trimmed.length < 8) {
      toast.error("Enter a reason (at least 8 characters)");
      return;
    }
    setBusy(true);
    try {
      await postApiProjectAdminOverride(workspaceId, projectId, trimmed);
      toast.success("Production authorized under admin override");
      setOpen(false);
      setReason("");
      await reload();
      onAuthorized?.();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Override authorization failed"
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className={cn(
        "rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2.5 text-sm text-amber-950",
        className
      )}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          {overrideActive ? (
            <>
              <AdminOverrideStatusBadge />
              <p className="text-xs text-amber-900/80">
                Authorized by {state.override?.authorizedByName}
                {": "}
                {state.override?.reason}
              </p>
            </>
          ) : (
            <>
              <p className="font-medium">
                Client approval / onboarding incomplete
              </p>
              <p className="text-xs text-amber-900/80">
                Approve a contract baseline and complete onboarding before
                creating sprints - or start under internal admin authorization.
              </p>
            </>
          )}
        </div>
        {needsOverride && !overrideActive ? (
          <Button
            size="sm"
            variant="outline"
            className="shrink-0 border-amber-300 bg-white"
            onClick={() => setOpen(true)}
          >
            Start Without Client Approval
          </Button>
        ) : null}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Start Without Client Approval</DialogTitle>
            <DialogDescription>
              You are authorizing production planning under internal admin
              authority. This does not approve the client proposal, contract
              baseline, or NDA.
            </DialogDescription>
          </DialogHeader>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
            <li>Client has not approved the contract baseline.</li>
            <li>Onboarding may be incomplete.</li>
            <li>Production will start under internal admin authorization.</li>
            <li>
              This does not count as client approval or a signed agreement.
            </li>
          </ul>
          <div className="space-y-1.5">
            <label
              htmlFor="admin-override-reason"
              className="text-sm font-medium"
            >
              Reason (required)
            </label>
            <Textarea
              id="admin-override-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Why production must start before client approval..."
              rows={3}
              disabled={busy}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button disabled={busy} onClick={() => void confirm()}>
              Confirm override
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
