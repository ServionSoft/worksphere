"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeft, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { WorkSphereLogo } from "@/components/layout/logo";
import { WorkspaceSwitcher } from "@/components/layout/workspace-switcher";
import { mainNavGroups } from "@/components/layout/nav-config";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { useAuth } from "@/lib/auth-store";
import { cn } from "@/lib/utils";

interface AppSidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  className?: string;
  onNavigate?: () => void;
}

export function AppSidebar({
  collapsed,
  onToggle,
  className,
  onNavigate,
}: AppSidebarProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const isSuperAdmin = user?.role === "super_admin";

  return (
    <aside
      className={cn(
        "flex h-full flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200",
        collapsed
          ? "w-[var(--shell-sidebar-collapsed)]"
          : "w-[var(--shell-sidebar-width)]",
        className
      )}
    >
      <div
        className={cn(
          "shell-topbar flex items-center border-b border-sidebar-border px-2.5",
          collapsed ? "justify-center" : "justify-between gap-2"
        )}
      >
        <Link href="/" onClick={onNavigate} className="min-w-0">
          <WorkSphereLogo collapsed={collapsed} />
        </Link>
        {!collapsed ? (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onToggle}
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose />
          </Button>
        ) : null}
      </div>

      <div className={cn("px-2.5 py-2.5", collapsed && "px-1.5")}>
        <WorkspaceSwitcher collapsed={collapsed} />
      </div>

      <Separator />

      <ScrollArea className="flex-1">
        <SidebarNav
          groups={mainNavGroups}
          pathname={pathname}
          collapsed={collapsed}
          onNavigate={onNavigate}
        />
      </ScrollArea>

      {collapsed ? (
        <div className="border-t border-sidebar-border p-1.5">
          {isSuperAdmin ? (
            <Button
              variant="ghost"
              size="icon"
              className="mb-1 w-full"
              render={<Link href="/super-admin/dashboard" />}
              nativeButton={false}
              onClick={onNavigate}
              aria-label="Super Admin"
              title="Super Admin"
            >
              <Shield />
            </Button>
          ) : null}
          <Button
            variant="ghost"
            size="icon"
            className="w-full"
            onClick={onToggle}
            aria-label="Expand sidebar"
          >
            <PanelLeft />
          </Button>
        </div>
      ) : (
        <div className="border-t border-sidebar-border px-3 py-2.5">
          {isSuperAdmin ? (
            <Button
              size="sm"
              variant="outline"
              className="mb-2 w-full justify-start"
              render={<Link href="/super-admin/dashboard" />}
              nativeButton={false}
              onClick={onNavigate}
            >
              <Shield data-icon="inline-start" />
              Super Admin
            </Button>
          ) : null}
          <p className="text-[10px] text-muted-foreground">WorkSphere · Agency</p>
        </div>
      )}
    </aside>
  );
}
