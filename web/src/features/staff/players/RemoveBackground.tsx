"use client";
// Removes a player's profile background after asking why, on their Manage view (`manage_bans`). They can choose
// another; the removal goes in the staff log.
import { Trash2 } from "lucide-react";
import { usePathname } from "next/navigation";
import { type FormEvent, useId, useState } from "react";
import { api } from "@/api/client";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Input } from "@/ui/Input";
import { useStaffAction } from "../useStaffAction";

export function RemoveBackground({
  steamid,
  playerName,
}: {
  steamid: string;
  playerName: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const action = useStaffAction();
  const formId = useId();
  if (!usePathname().endsWith("/manage")) return null;

  function close() {
    setOpen(false);
    action.clearError();
  }

  async function remove(event: FormEvent) {
    event.preventDefault();
    const done = await action.run(
      () =>
        api.DELETE("/v1/players/{player}/background", {
          params: { path: { player: steamid } },
          body: { reason },
        }),
      "The background couldn't be removed. Try again.",
    );
    if (done) {
      close();
      setReason("");
    }
  }

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)} className="motion-enter">
        <Trash2 aria-hidden />
        Remove background
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={`Remove ${playerName}'s background?`}
        footer={
          <>
            <Button variant="ghost" onClick={close}>
              Keep it
            </Button>
            <Button
              variant="primary"
              type="submit"
              form={formId}
              disabled={action.busy}
            >
              {action.busy ? "Removing…" : "Remove"}
            </Button>
          </>
        }
      >
        <form id={formId} onSubmit={remove} className="flex flex-col gap-3">
          <p className="text-text-muted">
            Their header goes back to plain. They can choose another background.
          </p>
          <label className="flex flex-col gap-1.5 text-sm">
            Reason, for staff only
            <Input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={500}
              required
              data-autofocus
            />
          </label>
          {action.error && (
            <p className="text-danger text-sm">{action.error}</p>
          )}
        </form>
      </Dialog>
    </>
  );
}
