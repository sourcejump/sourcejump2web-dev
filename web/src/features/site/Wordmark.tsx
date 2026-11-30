// The SOURCEJUMP wordmark: text only, in Play capitals, with JUMP in the accent. `short` is the SJ monogram
// for the collapsed side panel.
import { classNames } from "@/ui/classNames";

export function Wordmark({
  className,
  short = false,
}: {
  className?: string;
  short?: boolean;
}) {
  return (
    <span
      className={classNames(
        "font-brand text-lg font-bold tracking-wide whitespace-nowrap uppercase",
        className,
      )}
    >
      {short ? "S" : "Source"}
      <span className="text-accent">{short ? "J" : "Jump"}</span>
    </span>
  );
}
