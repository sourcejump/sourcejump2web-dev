"use client";
// Sends the player to Steam to sign in, and back to this page afterwards.
import { SteamIcon } from "@/ui/BrandIcons";
import { classNames } from "@/ui/classNames";
import { useReturnTo } from "./useReturnTo";

/** `block` is the side panel's full-width version; otherwise a compact header button. */
export function SignInButton({ block = false }: { block?: boolean }) {
  const returnTo = useReturnTo();
  return (
    <SteamSignInAction
      href={`/v1/auth/steam?return_to=${encodeURIComponent(returnTo)}`}
      variant={block ? "rail" : "compact"}
    />
  );
}

export function SteamSignInAction({
  href,
  variant = "standalone",
}: {
  href?: string;
  variant?: "rail" | "compact" | "standalone";
}) {
  const rail = variant === "rail";
  const compact = variant === "compact";
  const style = classNames(
    "bg-text text-bg inline-flex items-center justify-center gap-2.5 rounded-lg text-sm font-semibold whitespace-nowrap transition duration-(--duration-fast)",
    href ? "hover:bg-text/85 active:scale-98" : "cursor-not-allowed",
    rail
      ? "rail-collapsed:size-10 rail-collapsed:px-0 h-11 w-full px-4"
      : compact
        ? "h-9 px-3"
        : "h-11 px-4",
  );
  const content = (
    <>
      <SteamIcon aria-hidden className="size-4.5 shrink-0" />
      <span className={rail ? "rail-collapsed:sr-only" : undefined}>
        {compact ? "Sign in" : "Sign in with Steam"}
      </span>
    </>
  );

  return href ? (
    <a
      href={href}
      className={style}
      data-tooltip={rail ? "Sign in with Steam" : undefined}
    >
      {content}
    </a>
  ) : (
    <button type="button" className={style} disabled>
      {content}
    </button>
  );
}
