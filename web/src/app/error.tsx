"use client";
// The page for an unexpected failure while showing any page below the root layout, so the header and footer stay
// and the player can try again or move on, instead of a blank error screen.
import { useEffect } from "react";
import { PageErrorMessage } from "@/features/site/PageErrorMessage";

export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    // The server logs its own failures; this keeps the browser's in its console for whoever reports one.
    console.error(error);
  }, [error]);

  return <PageErrorMessage retry={retry} />;
}
