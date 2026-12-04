import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type PageFrameWidth = "default" | "wide" | "full";

interface PageFrameProps {
  children: ReactNode;
  className?: string;
  /** Content max width. Shells default to wide work area. */
  width?: PageFrameWidth;
  /** Optional right contextual panel (task/project properties). */
  contextPanel?: ReactNode;
}

const widthClass: Record<PageFrameWidth, string> = {
  default: "max-w-[1280px]",
  wide: "max-w-[1480px]",
  full: "max-w-none",
};

/**
 * Primary content frame for portal shells.
 * Prefer full work-area width over nested card cages.
 */
export function PageFrame({
  children,
  className,
  width = "wide",
  contextPanel,
}: PageFrameProps) {
  if (contextPanel) {
    return (
      <div
        className={cn(
          "mx-auto grid w-full gap-0 lg:grid-cols-[minmax(0,1fr)_minmax(240px,320px)]",
          widthClass[width],
          className
        )}
      >
        <div className="min-w-0 px-4 py-4 sm:px-5 lg:px-6">{children}</div>
        <aside className="hidden min-h-0 border-l border-border bg-card/40 lg:block">
          {contextPanel}
        </aside>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "mx-auto w-full px-4 py-4 sm:px-5 lg:px-6",
        widthClass[width],
        className
      )}
    >
      {children}
    </div>
  );
}

interface ContextPanelProps {
  title?: string;
  description?: string;
  children: ReactNode;
  className?: string;
  actions?: ReactNode;
}

/** Optional right-rail panel for entity properties / activity. */
export function ContextPanel({
  title,
  description,
  children,
  className,
  actions,
}: ContextPanelProps) {
  return (
    <div className={cn("flex h-full flex-col", className)}>
      {(title || actions) && (
        <div className="flex items-start justify-between gap-2 border-b border-border px-4 py-3">
          <div className="min-w-0">
            {title ? (
              <h2 className="text-section-title truncate">{title}</h2>
            ) : null}
            {description ? (
              <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
            ) : null}
          </div>
          {actions}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">{children}</div>
    </div>
  );
}
