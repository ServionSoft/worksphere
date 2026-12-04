import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface SectionCardProps {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}

export function SectionCard({
  title,
  description,
  action,
  children,
  className,
  bodyClassName,
}: SectionCardProps) {
  return (
    <section
      className={cn(
        "rounded-md border border-border bg-card",
        className
      )}
    >
      <div className="flex flex-col gap-2 border-b border-border px-3.5 py-2.5 sm:flex-row sm:items-start sm:justify-between sm:px-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-section-title">{title}</h2>
          {description ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {action ? (
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {action}
          </div>
        ) : null}
      </div>
      <div className={cn("p-3.5 sm:p-4", bodyClassName)}>{children}</div>
    </section>
  );
}
