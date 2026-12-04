"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Bell,
  HelpCircle,
  LogOut,
  Menu,
  PanelLeft,
  PanelLeftClose,
  Plus,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { WorkSphereLogo } from "@/components/layout/logo";
import { PageFrame } from "@/components/layout/page-frame";
import { SidebarNav, type SidebarNavGroup } from "@/components/layout/sidebar-nav";
import { WorkspaceSwitcher } from "@/components/layout/workspace-switcher";
import {
  clientNavGroups,
  developerNavGroups,
  portalBreadcrumbs,
  type PortalNavItem,
} from "@/components/portal/portal-nav";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { useRequiredAuth } from "@/lib/auth-store";
import { initials } from "@/lib/format";
import { useWorkspaceStore } from "@/lib/workspace-store";
import { cn } from "@/lib/utils";
import type { PortalKind } from "@/lib/portal-types";
import { toast } from "sonner";

interface PortalShellProps {
  children: React.ReactNode;
  portal: PortalKind;
  nav: PortalNavItem[];
  brandSubtitle: string;
  showWorkspaceSwitcher?: boolean;
}

export function PortalShell({
  children,
  portal,
  nav: _nav,
  brandSubtitle,
  showWorkspaceSwitcher = false,
}: PortalShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useRequiredAuth();
  const { portalNotifications, markNotificationRead, searchQuery, setSearchQuery } =
    useWorkspaceStore();
  const [collapsed, setCollapsed] = useLocalStorage(
    `worksphere.${portal}.sidebar`,
    false
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const crumbs = portalBreadcrumbs(pathname);
  const notes = portalNotifications.filter(
    (n) => n.portal === portal && n.userId === user.id
  );
  const unread = notes.filter((n) => !n.read).length;
  const groups: SidebarNavGroup[] =
    portal === "client" ? clientNavGroups : developerNavGroups;
  const homeHref = groups[0]?.items[0]?.href ?? `/${portal}/dashboard`;
  const notificationsHref =
    portal === "client" ? "/client/notifications" : "/developer/notifications";
  const searchTarget =
    portal === "client" ? "/client/projects" : "/developer/marketplace";

  return (
    <div className="flex h-svh overflow-hidden bg-background">
      <div className="hidden lg:block">
        <PortalSidebar
          groups={groups}
          collapsed={collapsed}
          onToggle={() => setCollapsed((v) => !v)}
          brandSubtitle={brandSubtitle}
          pathname={pathname}
          homeHref={homeHref}
          showWorkspaceSwitcher={showWorkspaceSwitcher}
        />
      </div>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          className="w-[var(--shell-sidebar-width)] p-0"
          showCloseButton={false}
        >
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <PortalSidebar
            groups={groups}
            collapsed={false}
            onToggle={() => setMobileOpen(false)}
            onNavigate={() => setMobileOpen(false)}
            brandSubtitle={brandSubtitle}
            pathname={pathname}
            homeHref={homeHref}
            className="w-full border-r-0"
            showWorkspaceSwitcher={showWorkspaceSwitcher}
          />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="shell-topbar sticky top-0 z-30 flex items-center gap-2 border-b border-border bg-background/95 px-3 backdrop-blur supports-backdrop-filter:bg-background/90 sm:gap-3 sm:px-4">
          <Button
            variant="ghost"
            size="icon-sm"
            className="lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
          >
            <Menu />
          </Button>

          <Breadcrumb className="hidden min-w-0 md:block">
            <BreadcrumbList>
              {crumbs.map((crumb, index) => {
                const isLast = index === crumbs.length - 1;
                return (
                  <div key={crumb.href} className="contents">
                    <BreadcrumbItem>
                      {isLast ? (
                        <BreadcrumbPage className="max-w-40 truncate text-[13px]">
                          {crumb.label}
                        </BreadcrumbPage>
                      ) : (
                        <BreadcrumbLink
                          className="text-[13px]"
                          render={<Link href={crumb.href} />}
                        >
                          {crumb.label}
                        </BreadcrumbLink>
                      )}
                    </BreadcrumbItem>
                    {!isLast ? <BreadcrumbSeparator /> : null}
                  </div>
                );
              })}
            </BreadcrumbList>
          </Breadcrumb>

          <div className="relative ml-auto w-full max-w-[14rem] sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search…"
              aria-label="Search"
              className="h-7 border-border/80 bg-muted/30 pl-7 text-[13px]"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  const q = searchQuery.trim();
                  router.push(
                    q
                      ? `${searchTarget}?q=${encodeURIComponent(q)}`
                      : searchTarget
                  );
                }
              }}
            />
          </div>

          <div className="flex items-center gap-1">
            {portal === "developer" ? (
              <Button
                size="sm"
                variant="outline"
                className="hidden h-7 sm:inline-flex"
                onClick={() => router.push("/developer/marketplace")}
              >
                <Plus data-icon="inline-start" />
                Browse
              </Button>
            ) : null}

            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="relative"
                    aria-label="Notifications"
                  />
                }
              >
                <Bell />
                {unread > 0 ? (
                  <span className="absolute top-1 right-1 size-1.5 rounded-full bg-foreground" />
                ) : null}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Notifications</DropdownMenuLabel>
                  {notes.slice(0, 5).map((n) => (
                    <DropdownMenuItem
                      key={n.id}
                      className="flex flex-col items-start gap-0.5 py-2"
                      onClick={() => {
                        markNotificationRead(n.id);
                        if (n.href) router.push(n.href);
                        else toast.message(n.title, { description: n.body });
                      }}
                    >
                      <span className="flex w-full items-center justify-between gap-2">
                        <span className="font-medium">{n.title}</span>
                        {!n.read ? (
                          <span className="size-1.5 rounded-full bg-foreground" />
                        ) : null}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {n.body}
                      </span>
                    </DropdownMenuItem>
                  ))}
                  {notes.length === 0 ? (
                    <DropdownMenuItem disabled>No notifications</DropdownMenuItem>
                  ) : null}
                </DropdownMenuGroup>
                <DropdownMenuItem onClick={() => router.push(notificationsHref)}>
                  View all notifications
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Help"
              className="hidden sm:inline-flex"
              render={<a href="mailto:support@worksphere.app" />}
              nativeButton={false}
            >
              <HelpCircle />
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="rounded-full"
                  />
                }
              >
                <Avatar className="size-6">
                  <AvatarFallback className="bg-muted text-[10px] text-foreground">
                    {initials(user.name)}
                  </AvatarFallback>
                </Avatar>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>
                    <div className="flex flex-col">
                      <span>{user.name}</span>
                      <span className="text-xs font-normal text-muted-foreground">
                        {user.email}
                      </span>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => router.push(`/${portal}/settings`)}
                  >
                    Account
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={logout}>
                  <LogOut />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto">
          <PageFrame width="wide">{children}</PageFrame>
        </main>
      </div>
    </div>
  );
}

function PortalSidebar({
  groups,
  collapsed,
  onToggle,
  onNavigate,
  brandSubtitle,
  pathname,
  homeHref,
  className,
  showWorkspaceSwitcher = false,
}: {
  groups: SidebarNavGroup[];
  collapsed: boolean;
  onToggle: () => void;
  onNavigate?: () => void;
  brandSubtitle: string;
  pathname: string;
  homeHref: string;
  className?: string;
  showWorkspaceSwitcher?: boolean;
}) {
  return (
    <aside
      className={cn(
        "flex h-full flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200",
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
        <Link href={homeHref} onClick={onNavigate} className="min-w-0">
          <WorkSphereLogo collapsed={collapsed} />
        </Link>
        {!collapsed ? (
          <Button variant="ghost" size="icon-sm" onClick={onToggle}>
            <PanelLeftClose />
          </Button>
        ) : null}
      </div>

      {showWorkspaceSwitcher ? (
        <div className="border-b border-sidebar-border px-2.5 py-2.5">
          <WorkspaceSwitcher collapsed={collapsed} />
        </div>
      ) : null}

      {!collapsed ? (
        <div className="px-3 py-2">
          <p className="truncate text-[11px] text-muted-foreground">
            {brandSubtitle}
          </p>
        </div>
      ) : null}

      <Separator />

      <ScrollArea className="flex-1">
        <SidebarNav
          groups={groups}
          pathname={pathname}
          collapsed={collapsed}
          onNavigate={onNavigate}
        />
      </ScrollArea>

      {collapsed ? (
        <div className="border-t border-sidebar-border p-1.5">
          <Button
            variant="ghost"
            size="icon"
            className="w-full"
            onClick={onToggle}
          >
            <PanelLeft />
          </Button>
        </div>
      ) : null}
    </aside>
  );
}
