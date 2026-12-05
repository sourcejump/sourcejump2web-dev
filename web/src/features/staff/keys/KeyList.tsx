import { Server as ServerIcon } from "lucide-react";
import { api, type Schemas } from "@/api/client";
import { signedInPlayer } from "@/features/auth/signedInPlayer";
import { formatDate, formatDateTime, formatSince } from "@/features/runs/time";
import { Badge } from "@/ui/Badge";
import { Page } from "@/ui/Page";
import { Tooltip } from "@/ui/Tooltip";
import { ReadFailure } from "../ReadFailure";
import { RestoreInvalidation } from "../runs/RestoreInvalidation";
import { readAsStaff } from "../staffApi";
import { IssueKey } from "./IssueKey";
import { RevokeKey } from "./RevokeKey";

type Server = Schemas["KeyedServer"];
type Invalidation = Schemas["InvalidationEntry"];

export function StaffKeysPage() {
  return (
    <Page width="fill" className="gap-4">
      <KeyList />
    </Page>
  );
}

async function KeyList() {
  const [result, me] = await Promise.all([
    readAsStaff((headers) => api.GET("/v1/staff/keys", { headers })),
    signedInPlayer(),
  ]);
  if (!("data" in result)) {
    return (
      <>
        <h1 className="font-display text-3xl font-bold">API keys</h1>
        <ReadFailure failure={result} />
      </>
    );
  }
  const { servers } = result.data;
  const mayInvalidate = me?.privileges.includes("invalidate_runs") ?? false;
  const restorable = new Map(
    mayInvalidate
      ? await Promise.all(
          servers
            .filter((server) => server.invalidated_runs > 0)
            .map(async (server) => {
              const result = await readAsStaff((headers) =>
                api.GET("/v1/staff/invalidations", {
                  params: { query: { server: server.id } },
                  headers,
                }),
              );
              const holding =
                "data" in result
                  ? result.data.invalidations.filter((i) => i.still_invalid > 0)
                  : [];
              return [server.id, holding] as const;
            }),
        )
      : [],
  );

  return (
    <KeyInventory
      servers={servers}
      mayInvalidate={mayInvalidate}
      restorable={restorable}
    />
  );
}

function KeyInventory({
  servers,
  mayInvalidate = false,
  restorable,
}: {
  servers: Server[];
  mayInvalidate?: boolean;
  restorable?: Map<number, Invalidation[]>;
}) {
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="font-display text-3xl font-bold">API keys</h1>
        </div>
        <IssueKey />
      </header>
      {servers.length === 0 ? (
        <p className="border-border bg-surface text-text-muted rounded-xl border p-4 text-sm">
          No server has a key yet. Issue one when a server owner asks for it.
        </p>
      ) : (
        <div className="@container">
          <ul className="grid gap-3 @3xl:grid-cols-2">
            {servers.map((server) => (
              <ServerKeyCard
                key={server.id}
                server={server}
                mayInvalidate={mayInvalidate}
                restorable={restorable?.get(server.id) ?? []}
              />
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function ServerKeyCard({
  server,
  mayInvalidate,
  restorable,
}: {
  server: Server;
  mayInvalidate: boolean;
  restorable: Invalidation[];
}) {
  const { key, last_heartbeat: heard, revoked_at: revokedAt } = server;
  const validRuns = server.runs - server.invalidated_runs;
  return (
    <li className="border-border bg-surface flex min-w-0 flex-col rounded-xl border">
      <div className="flex flex-wrap items-start justify-between gap-2 px-4 py-3">
        <div className="flex min-w-0 items-start gap-2">
          <ServerIcon
            aria-hidden
            className="text-accent mt-0.5 size-4 shrink-0"
          />
          <div className="min-w-0">
            <h2 className="font-display text-sm font-bold wrap-anywhere">
              {server.name}
            </h2>
            <p className="text-text-muted text-xs wrap-anywhere tabular-nums">
              {heard ? heard.address : "Never heard from"}
            </p>
          </div>
        </div>
        <Badge tone={key ? "success" : revokedAt ? "danger" : "neutral"}>
          {key ? "Active" : revokedAt ? "Revoked" : "No key"}
        </Badge>
      </div>
      <dl className="border-border grid grow grid-cols-2 gap-3 border-y px-4 py-3 sm:grid-cols-3">
        <div className="min-w-0">
          <dt className="text-text-muted text-xs">Key</dt>
          <dd className="mt-1 text-sm">
            {key ? (
              <>
                <code className="font-mono wrap-anywhere tabular-nums">
                  {key.prefix}…
                </code>
                <p className="text-text-muted text-xs">
                  Issued {formatDate(key.created_at)}
                </p>
              </>
            ) : (
              <>
                <span className="text-text-muted">No key</span>
                {revokedAt && (
                  <p className="text-text-muted text-xs">
                    Revoked {formatDate(revokedAt)}
                  </p>
                )}
              </>
            )}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-text-muted text-xs">Runs</dt>
          <dd className="mt-1 text-sm tabular-nums">
            {server.runs.toLocaleString("en")}
            {server.invalidated_runs > 0 && (
              <p className="text-text-muted text-xs">
                {server.invalidated_runs.toLocaleString("en")} invalidated
              </p>
            )}
            {restorable.map((entry) => (
              <RestoreInvalidation
                key={entry.id}
                target={{ invalidation: entry.id }}
                runs={entry.still_invalid}
              />
            ))}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-text-muted text-xs">Last heard</dt>
          <dd className="mt-1 text-sm">
            {heard ? (
              <Tooltip content={formatDateTime(heard.received_at)}>
                <time
                  dateTime={heard.received_at}
                  tabIndex={0}
                  className="rounded-sm tabular-nums"
                >
                  {formatSince(heard.received_at)}
                </time>
              </Tooltip>
            ) : (
              <span className="text-text-muted">Never</span>
            )}
          </dd>
        </div>
      </dl>
      <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-2">
        <IssueKey
          server={{ id: server.id, name: server.name, current: key?.prefix }}
        />
        {key && (
          <RevokeKey
            prefix={key.prefix}
            serverName={server.name}
            validRuns={mayInvalidate ? validRuns : 0}
          />
        )}
      </div>
    </li>
  );
}
