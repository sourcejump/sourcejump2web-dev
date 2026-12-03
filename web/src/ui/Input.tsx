// A single-line text field, optionally with a leading icon (e.g. search).
import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { classNames } from "./classNames";
import { fieldInteraction, fieldSurface } from "./controlStyles";

export function Input({
  icon: Icon,
  size = "md",
  type,
  className,
  ...props
}: {
  icon?: LucideIcon;
  /** `sm` matches the height of a ChoiceMenu, for a field in a row of them. */
  size?: "sm" | "md";
} & Omit<ComponentProps<"input">, "size">) {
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
          )}
        />
      )}
      <input
        type={type}
        className={classNames(
          fieldSurface,
          fieldInteraction,
          "w-full px-3",
          size === "sm" ? "h-9" : "h-10",
          Icon && "pl-9",
        )}
        {...props}
      />
    </span>
  );
}
