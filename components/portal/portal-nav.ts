import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  FolderKanban,
  BadgeCheck,
  FileText,
  MessageSquare,
  Receipt,
  Bell,
  Settings,
  Store,
  Briefcase,
  Upload,
  Wallet,
  UserRound,
} from "lucide-react";
import type { SidebarNavGroup, SidebarNavItem } from "@/components/layout/sidebar-nav";
import { flattenNavGroups } from "@/components/layout/sidebar-nav";

export interface PortalNavItem {
  title: string;
  href: string;
  icon: LucideIcon;
}

export const clientNavGroups: SidebarNavGroup[] = [
  {
    id: "workspace",
    label: "Workspace",
    items: [
      { title: "Dashboard", href: "/client/dashboard", icon: LayoutDashboard },
      { title: "My Projects", href: "/client/projects", icon: FolderKanban },
      { title: "Proposals", href: "/client/proposals", icon: FileText },
      { title: "Legal", href: "/client/legal", icon: FileText },
      { title: "Approvals", href: "/client/approvals", icon: BadgeCheck },
    ],
  },
  {
    id: "library",
    label: "Library",
    items: [
      { title: "Documents", href: "/client/documents", icon: FileText },
      { title: "Messages", href: "/client/messages", icon: MessageSquare },
      { title: "Billing", href: "/client/billing", icon: Receipt },
    ],
  },
  {
    id: "account",
    label: "Account",
    items: [
      { title: "Notifications", href: "/client/notifications", icon: Bell },
      { title: "Settings", href: "/client/settings", icon: Settings },
    ],
  },
];

export const developerNavGroups: SidebarNavGroup[] = [
  {
    id: "work",
    label: "Work",
    items: [
      {
        title: "Dashboard",
        href: "/developer/dashboard",
        icon: LayoutDashboard,
      },
      { title: "Marketplace", href: "/developer/marketplace", icon: Store },
      { title: "My Projects", href: "/developer/projects", icon: FolderKanban },
      {
        title: "My Assignments",
        href: "/developer/my-tasks",
        icon: Briefcase,
      },
      { title: "Submissions", href: "/developer/submissions", icon: Upload },
      { title: "Documents", href: "/developer/documents", icon: FileText },
    ],
  },
  {
    id: "money",
    label: "Earnings",
    items: [
      { title: "Earnings", href: "/developer/earnings", icon: Wallet },
    ],
  },
  {
    id: "account",
    label: "Account",
    items: [
      { title: "Messages", href: "/developer/messages", icon: MessageSquare },
      {
        title: "Notifications",
        href: "/developer/notifications",
        icon: Bell,
      },
      { title: "My Profile", href: "/developer/profile", icon: UserRound },
      { title: "Settings", href: "/developer/settings", icon: Settings },
    ],
  },
];

export const clientNav: PortalNavItem[] = flattenNavGroups(
  clientNavGroups
) as SidebarNavItem[];

export const developerNav: PortalNavItem[] = flattenNavGroups(
  developerNavGroups
) as SidebarNavItem[];

export function portalBreadcrumbs(pathname: string) {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 0) return [{ label: "Home", href: "/" }];
  const crumbs: Array<{ label: string; href: string }> = [];
  let href = "";
  for (const part of parts) {
    href += `/${part}`;
    const label = part
      .replace(/-/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
    crumbs.push({ label, href });
  }
  return crumbs;
}
