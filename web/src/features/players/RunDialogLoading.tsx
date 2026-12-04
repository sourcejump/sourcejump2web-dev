import { LoaderCircle } from "lucide-react";
import { classNames } from "@/ui/classNames";

const runDialogRow =
  "bg-surface-raised grid items-start gap-x-3 gap-y-1 rounded-md border px-3 py-2.5";

const runDialogColumns = { gridTemplateColumns: "minmax(0, 1fr) auto" };

const placeholder =
  "bg-border-strong block rounded-sm motion-safe:motion-skeleton";

export function RunDialogLoading({
  count,
  label,
}: {
  count: number;
  label: string;
}) {
  return (
    <div role="status" className="grid gap-2">
      <p className="text-text-muted flex items-center gap-2 pb-1 text-sm">
        <LoaderCircle
          aria-hidden
          className="text-accent-hover size-4 motion-safe:animate-spin"
        />
        {label}
      </p>
      {Array.from({ length: Math.min(count, 4) }, (_, index) => (
        <div
          key={index}
          aria-hidden
          className={classNames(runDialogRow, "border-border")}
          style={runDialogColumns}
        >
          <div className="flex h-6 items-center gap-2">
            <span className={classNames(placeholder, "size-6 rounded-full")} />
            <span className={classNames(placeholder, "h-3 w-24")} />
          </div>
          <div className="flex h-5 items-center justify-end">
            <span className={classNames(placeholder, "h-3 w-12")} />
          </div>
          <div className="flex h-4 items-center">
            <span className={classNames(placeholder, "h-2.5 w-28")} />
          </div>
          <div className="flex h-4 items-center justify-end">
            <span className={classNames(placeholder, "h-2.5 w-10")} />
          </div>
        </div>
      ))}
    </div>
  );
}
