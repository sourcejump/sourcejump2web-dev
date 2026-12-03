// A multi-line text field, styled like Input: tall for a post's text, short for a comment.
import type { ComponentProps } from "react";
import { classNames } from "./classNames";
import { fieldInteraction, fieldSurface } from "./controlStyles";

const heights = { md: "min-h-40", sm: "min-h-20" };

export function Textarea({
  className,
  size = "md",
  ...props
}: ComponentProps<"textarea"> & { size?: keyof typeof heights }) {
  return (
    <textarea
      className={classNames(
        fieldSurface,
        fieldInteraction,
        "w-full px-3 py-2 leading-relaxed",
        heights[size],
        className,
      )}
      {...props}
    />
  );
}
