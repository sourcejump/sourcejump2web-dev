// A native drop-down for a form, styled like Input: the browser's own list, which suits long lists (countries)
// and phones. For choices that change a view in place, use ChoiceMenu instead.
import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { classNames } from "./classNames";
import { dropdownHover, fieldInteraction, fieldSurface } from "./controlStyles";

export function Select({ className, ...props }: ComponentProps<"select">) {
  return (
    <span className={classNames("relative flex items-center", className)}>
      <select
        className={classNames(
          fieldSurface,
          fieldInteraction,
          dropdownHover,
          "form-select h-10 w-full appearance-none pr-9 pl-3",
        )}
        {...props}
      />
      <ChevronDown
        aria-hidden
        className="text-text-subtle pointer-events-none absolute right-3 size-4"
      />
    </span>
  );
}
