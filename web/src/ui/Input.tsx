// A single-line text field, optionally with a leading icon (e.g. search).
import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { classNames } from "./classNames";

export function Input({
  icon: Icon,
  className,
  type,
  ...props
}: { icon?: LucideIcon } & ComponentProps<"input">) {
  const search = type === "search";
  return (
    <span
      className={classNames(
        "group/input relative flex items-center",
        className,
      )}
    >
      {Icon && (
        <Icon
          aria-hidden
          className={classNames(
            "text-text-subtle pointer-events-none absolute left-3 size-4",
            search &&
              "group-focus-within/input:text-accent transition-colors duration-(--duration-fast)",
          )}
        />
      )}
      <input
        type={type}
        className={classNames(
          "border-border bg-bg text-text h-10 w-full rounded-md border px-3 text-sm",
          "placeholder:text-text-subtle transition-colors duration-(--duration-fast)",
          "hover:border-border-strong focus:outline-hidden",
          search ? "focus:border-border-strong" : "focus:border-accent",
          Icon && "pl-9",
        )}
        {...props}
      />
    </span>
  );
}
