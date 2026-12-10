"use client";
// The badge dialog, over whichever page is open (`?badge=` in the address). It opens the moment a badge is
// clicked and loads inside, as the run dialog does; the browser sends the session, so a signed-in viewer
// sees their own progress.
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, type Schemas } from "@/api/client";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { BADGE_PARAM, closeBadge, HOLDER_PARAM } from "./badgeDialog";
import { BadgeDetails } from "./BadgeDetails";

type Loaded = { key: string } & (
  { badge: Schemas["BadgeDetail"] } | { error: string }
);

const FAILED = "This badge couldn't be loaded. Try again in a moment.";

export function BadgeDialogHost() {
  const params = useSearchParams();
  const id = params.get(BADGE_PARAM);
  const holder = params.get(HOLDER_PARAM) ?? undefined;
  const key = id && `${id}-${holder ?? ""}`;
  const [loaded, setLoaded] = useState<Loaded>();

  useEffect(() => {
    if (!id || !key) return;
    let current = true;
    api
      .GET("/v1/badges/{id}", {
        params: { path: { id: Number(id) }, query: { holder } },
      })
      .then((result) =>
        result.data
          ? { key, badge: result.data }
          : {
              key,
              error:
                result.response.status === 404
                  ? "There is no such badge."
                  : FAILED,
            },
      )
      .catch(() => ({ key, error: FAILED }))
      .then((result) => current && setLoaded(result));
    return () => {
      current = false;
    };
  }, [id, key, holder]);

  if (!id) return null;
  const shown = loaded?.key === key ? loaded : undefined;
  const badge = shown && "badge" in shown ? shown.badge : undefined;

  return (
    <Dialog
      open
      onClose={closeBadge}
      title={badge?.name ?? "Badge"}
      footer={
        <Button variant="ghost" onClick={closeBadge}>
          Close
        </Button>
      }
    >
      {!shown ? null : badge ? (
        <BadgeDetails badge={badge} />
      ) : (
        <p className="text-text-muted">{"error" in shown && shown.error}</p>
      )}
    </Dialog>
  );
}
