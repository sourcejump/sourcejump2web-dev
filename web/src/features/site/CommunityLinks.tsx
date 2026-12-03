import { classNames } from "@/ui/classNames";
import { communityLinks } from "./community";

export function CommunityLinks({
  className,
  linkClassName,
}: {
  className: string;
  linkClassName: string;
}) {
  return (
    <nav aria-label="Community" className={className}>
      {communityLinks.map(({ label, href, Icon, size }) => (
        <a
          key={href}
          href={href}
          target="_blank"
          rel="noreferrer"
          aria-label={label}
          data-tooltip={label}
          className={classNames(
            "text-text-muted hover:bg-surface-raised hover:text-text flex shrink-0 items-center justify-center rounded-md transition-colors duration-(--duration-fast)",
            linkClassName,
          )}
        >
          <Icon
            aria-hidden
            className={classNames(
              size,
              "block shrink-0",
              label === "Instagram" && "lg:-translate-x-px lg:translate-y-px",
            )}
          />
        </a>
      ))}
    </nav>
  );
}
