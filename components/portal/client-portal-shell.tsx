"use client";

import { PortalShell } from "@/components/portal/portal-shell";
import { clientNav } from "@/components/portal/portal-nav";
import { useAuth } from "@/lib/auth-store";
import { useWorkspaceStore } from "@/lib/workspace-store";

export function ClientPortalShell({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { workspace } = useWorkspaceStore();
  // PortalShell calls useRequiredAuth. Mount it only after a session exists
  // so the page slot below can still render and suspend on its own.
  if (!user) return children;

  const label = workspace?.name?.trim() || "Client";
  return (
    <PortalShell
      portal="client"
      nav={clientNav}
      brandSubtitle={`Client Portal · ${label}`}
      showWorkspaceSwitcher
    >
      {children}
    </PortalShell>
  );
}
