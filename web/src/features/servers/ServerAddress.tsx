"use client";
// A server's address with a button to copy it, for pasting into the game's console.
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { classNames } from "@/ui/classNames";

export function ServerAddress({
  address,
  className,
}: {
  address: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Without clipboard access (an insecure context or a refusal) the address is still there to select.
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copy ${address}`}
      className={classNames(
        "group/address text-text-muted hover:text-text focus-visible:ring-accent pointer-events-auto inline-flex max-w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md px-1 py-1 text-xs tabular-nums transition-colors duration-(--duration-fast) focus-visible:ring-2 focus-visible:outline-none",
        className,
      )}
    >
      <span className="min-w-0 text-left wrap-anywhere underline-offset-2 group-hover/address:underline">
        {address}
      </span>
      {copied ? (
        <Check aria-hidden className="text-success size-3.5 shrink-0" />
      ) : (
        <Copy aria-hidden className="size-3.5 shrink-0" />
      )}
      <span role="status" className="sr-only">
        {copied ? "Address copied" : ""}
      </span>
    </button>
  );
}
