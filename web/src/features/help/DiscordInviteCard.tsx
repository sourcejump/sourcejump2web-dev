// SourceJump's community invite and the public counts Discord returns for it.
import { Suspense, type CSSProperties } from "react";
import { cacheLife } from "next/cache";
import { ExternalLink } from "lucide-react";
import { DISCORD_URL } from "@/features/site/community";
import { DiscordIcon } from "@/ui/BrandIcons";
import { parseDiscordInvite } from "./discordInvite";

const formatCount = new Intl.NumberFormat("en");

export function DiscordInviteCard() {
  return (
    <section
      id="questions"
      aria-labelledby="questions-title"
      className="grid max-w-md scroll-mt-20 gap-3"
    >
      <div className="grid gap-1">
        <h2 id="questions-title" className="font-display text-xl font-bold">
          Questions?
        </h2>
        <p className="text-text-muted">
          Ask on the SourceJump Discord. Players there can help you get started.
        </p>
      </div>
      <Suspense fallback={<Invite />}>
        <PublicInvite />
      </Suspense>
    </section>
  );
}

async function PublicInvite() {
  const invite = await discordInvite().catch(() => undefined);
  return <Invite invite={invite} />;
}

function Invite({
  invite,
}: {
  invite?: Awaited<ReturnType<typeof discordInvite>>;
}) {
  return (
    <div className="help-discord-invite bg-surface-raised @container/invite relative isolate min-w-0 overflow-hidden rounded-xl p-4">
      {invite?.banner && (
        <div
          aria-hidden
          className="help-discord-art pointer-events-none absolute inset-0 -z-10"
          style={
            { "--discord-banner": `url("${invite.banner}")` } as CSSProperties
          }
        />
      )}
      <div className="flex min-w-0 flex-col gap-3 @xs/invite:flex-row @xs/invite:items-center @xs/invite:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          {invite?.icon ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={invite.icon}
              alt=""
              width={48}
              height={48}
              className="size-12 shrink-0 rounded-lg object-cover"
            />
          ) : (
            <span className="bg-accent-soft text-accent-hover grid size-12 shrink-0 place-items-center rounded-lg">
              <DiscordIcon className="size-6" />
            </span>
          )}
          <div className="min-w-0">
            <h3 className="font-display text-lg font-bold wrap-anywhere">
              {invite?.name ?? "SourceJump"}
            </h3>
            <div
              className={`flex flex-wrap gap-x-3 text-sm tabular-nums ${invite?.banner ? "text-text" : "text-text-muted"}`}
            >
              {invite?.online !== undefined && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className="bg-success size-2 rounded-full"
                  />
                  {formatCount.format(invite.online)} online
                </span>
              )}
              {invite?.members !== undefined && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className="bg-text/70 size-2 rounded-full"
                  />
                  {formatCount.format(invite.members)} members
                </span>
              )}
            </div>
          </div>
        </div>
        <a
          href={DISCORD_URL}
          target="_blank"
          rel="noreferrer"
          className="help-discord-join inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-md px-3 text-sm font-bold transition-colors"
        >
          Join Discord
          <ExternalLink aria-hidden className="size-4" />
        </a>
      </div>
    </div>
  );
}

async function discordInvite() {
  "use cache";
  cacheLife("minutes");
  const code = new URL(DISCORD_URL).pathname.split("/").pop();
  const response = await fetch(
    `https://discord.com/api/v10/invites/${encodeURIComponent(code ?? "")}?with_counts=true`,
    {
      signal: AbortSignal.timeout(3000),
    },
  );
  if (!response.ok) throw new Error(`Discord invite: ${response.status}`);
  return parseDiscordInvite(await response.json());
}
