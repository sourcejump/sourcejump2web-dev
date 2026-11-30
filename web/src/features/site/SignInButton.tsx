"use client";
// Sends the player to Steam to sign in, and back to this page afterwards.
import { SteamIcon } from "@/ui/BrandIcons";
import { classNames } from "@/ui/classNames";
import { useReturnTo } from "./useReturnTo";

/** `block` is the side panel's full-width version; otherwise a compact header button. */
export function SignInButton({ block = false }: { block?: boolean }) {
  const returnTo = useReturnTo();
  return (
    // A full page load, not a client navigation: the API redirects to Steam.
    <a
      href={`/v1/auth/steam?return_to=${encodeURIComponent(returnTo)}`}
      className={classNames(
        "bg-text text-bg hover:bg-text/85 flex items-center justify-center gap-2.5 rounded-lg font-semibold whitespace-nowrap transition duration-(--duration-fast) active:scale-98",
        block
          ? "rail-collapsed:size-10 rail-collapsed:px-0 h-11 w-full px-4 text-sm"
          : "max-xs:size-9 max-xs:px-0 h-9 px-3 text-sm",
      )}
      title="Sign in with Steam"
    >
      <SteamIcon className="size-4.5 shrink-0" />
      <span className={block ? "rail-collapsed:sr-only" : "max-xs:sr-only"}>
        {block ? "Sign in with Steam" : "Sign in"}
      </span>
    </a>
  );
}
