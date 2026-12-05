import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { classNames } from "@/ui/classNames";

export function ManagementSection({
  id,
  icon: Icon,
  title,
  hint,
  action,
  className,
  children,
}: {
  id: string;
  icon: LucideIcon;
  title: string;
  hint: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={classNames(
        "border-border bg-surface flex min-w-0 scroll-mt-20 flex-col rounded-xl border",
        className,
      )}
    >
      <header className="border-border flex flex-wrap items-start justify-between gap-3 border-b px-5 py-4">
        <div className="flex min-w-0 gap-3">
          <span className="bg-accent-soft text-accent grid size-8 shrink-0 place-items-center rounded-md">
            <Icon aria-hidden className="size-4" />
          </span>
          <div className="min-w-0">
            <h3 id={`${id}-title`} className="font-display font-bold">
              {title}
            </h3>
            <p className="text-text-muted mt-0.5 text-sm">{hint}</p>
          </div>
        </div>
        {action}
      </header>
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-5">{children}</div>
    </section>
  );
}

export function ManagementHeader({
  title,
  identity,
  status,
}: {
  title: string;
  identity: ReactNode;
  status?: ReactNode;
}) {
  return (
    <header className="border-border flex flex-wrap items-end justify-between gap-3 border-b pb-4">
      <div className="min-w-0">
        <h2 className="font-display text-2xl font-bold">{title}</h2>
        <div className="text-text-muted mt-1 flex flex-wrap items-center gap-2 text-sm wrap-anywhere">
          {identity}
        </div>
      </div>
      {status && <div className="flex flex-wrap gap-2">{status}</div>}
    </header>
  );
}
