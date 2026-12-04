// Navigation between the beginner guide and the command directory.
import { Link } from "@/ui/Link";

const helpPages = [
  { id: "guide", href: "/help", label: "Beginner guide" },
  { id: "commands", href: "/help/commands", label: "Game commands" },
] as const;

export function HelpNavigation({ current }: { current: "guide" | "commands" }) {
  return (
    <nav aria-label="Help pages" className="border-border flex gap-6 border-b">
      {helpPages.map(({ id, href, label }) => (
        <Link
          key={id}
          href={href}
          aria-current={id === current ? "page" : undefined}
          className="text-text hover:text-accent-hover aria-[current=page]:border-accent aria-[current=page]:text-accent-hover -mb-px flex min-h-11 items-center border-b-2 border-transparent px-1 font-semibold"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
