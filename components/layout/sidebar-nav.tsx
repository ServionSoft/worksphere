"use client";

import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SidebarNavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  ready?: boolean;
}

export interface SidebarNavGroup {
  id: string;
  label: string;
  items: SidebarNavItem[];
}

interface SidebarNavProps {
  groups: SidebarNavGroup[];
  pathname: string;
  collapsed?: boolean;
  onNavigate?: () => void;
  isActive?: (href: string, pathname: string) => boolean;
}

function defaultIsActive(href: string, pathname: string) {
  if (href === "/" || href === "/super-admin/dashboard") {
    return pathname === href || pathname === "/super-admin";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SidebarNav({
  groups,
  pathname,
  collapsed = false,
  onNavigate,
  isActive = defaultIsActive,
}: SidebarNavProps) {
  return (
    <nav className="flex flex-col gap-4 px-2 py-3" aria-label="Main">
      {groups.map((group) => (
        <div key={group.id} className="flex flex-col gap-0.5">
          {!collapsed ? (
            <p className="px-2.5 pb-1 text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
              {group.label}
            </p>
          ) : (
            <div className="mx-auto mb-1 h-px w-4 bg-sidebar-border" aria-hidden />
          )}
          {group.items.map((item) => {
            const active = isActive(item.href, pathname);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                title={collapsed ? item.title : undefined}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] font-medium transition-colors",
                  collapsed && "justify-center px-1.5",
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/75 hover:bg-sidebar-accent/80 hover:text-sidebar-foreground"
                )}
              >
                <Icon
                  className={cn(
                    "size-3.5 shrink-0",
                    active
                      ? "text-foreground"
                      : "text-muted-foreground group-hover:text-foreground"
                  )}
                  aria-hidden
                />
                {!collapsed ? (
                  <span className="truncate">{item.title}</span>
                ) : null}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function flattenNavGroups(groups: SidebarNavGroup[]): SidebarNavItem[] {
  return groups.flatMap((g) => g.items);
}
