"use client";

import { useSearchParams } from "next/navigation";
import type { Schemas } from "@/api/client";
import type { ServerPlayersPreview } from "@/features/home/ServerPlayers";
import { StaffServerRow } from "@/features/staff/servers/StaffServerRow";
import { useStaffServers } from "@/features/staff/servers/useStaffServers";
import { classNames } from "@/ui/classNames";
import { LinkTabs } from "@/ui/LinkTabs";
import { ServerRow } from "./ServerRow";
import { serverAddress } from "./serverAddressFormat";

type Server = Schemas["ListedServer"];
type StaffServer = Schemas["StaffServer"];
type View = "public" | "whitelist" | "staff";
export interface ServerPreview {
  rosters: Record<string, ServerPlayersPreview>;
  staffCases: StaffServer[];
}

export function ServerRows({
  servers,
  preview,
}: {
  servers: Server[];
  preview?: ServerPreview;
}) {
  return preview ? (
    <ServerDirectory servers={servers} preview={preview} />
  ) : (
    <LiveDirectory servers={servers} />
  );
}

function LiveDirectory({ servers }: { servers: Server[] }) {
  const staff = useStaffServers();
  return <ServerDirectory servers={servers} staff={staff} />;
}

function ServerDirectory({
  servers,
  preview,
  staff,
}: {
  servers: Server[];
  preview?: ServerPreview;
  staff?: ReturnType<typeof useStaffServers>;
}) {
  const params = useSearchParams();
  const requested = params.get("view");
  const view: View =
    requested === "whitelist" || (requested === "staff" && preview)
      ? requested
      : "public";
  const whitelist = view === "whitelist";
  const staffRows = view === "staff" ? preview?.staffCases : staff?.servers;
  const hasWhitelist = staff
    ? staff.servers.some(({ server }) => server?.whitelist)
    : servers.some(({ whitelist }) => whitelist);
  const shown = staffRows
    ? staffRows.filter(
        ({ server }) =>
          view === "staff" || (server?.whitelist ?? false) === whitelist,
      )
    : servers.filter((server) => server.whitelist === whitelist);

  const tabs = [
    { value: "public", label: "Public" },
    { value: "whitelist", label: "Whitelist" },
  ];
  if (preview) tabs.push({ value: "staff", label: "Staff cases" });

  return (
    <section
      aria-labelledby="servers"
      className="border-border bg-surface @container min-w-0 rounded-xl border"
    >
      <header className="border-border flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2.5">
        <div className="flex items-center gap-2">
          <h2 id="servers" className="text-sm font-semibold">
            Servers
          </h2>
          {preview && (
            <span className="text-text-muted text-xs">Sample data</span>
          )}
        </div>
        {(hasWhitelist || whitelist || preview) && (
          <LinkTabs
            label="Server lists"
            tabs={tabs.map(({ value, label }) => {
              const query = new URLSearchParams();
              if (preview) query.set("preview", "mock");
              if (value !== "public") query.set("view", value);
              return {
                href: query.size ? `/servers?${query}` : "/servers",
                label,
                current: view === value,
              };
            })}
          />
        )}
      </header>
      {shown.length ? (
        <ul
          className={classNames("grid gap-3 p-3", !staff && "@xl:grid-cols-2")}
        >
          {shown.map((row, index) => {
            if ("address" in row)
              return (
                <li key={row.address} className="min-w-0">
                  <StaffServerRow
                    server={row}
                    onChanged={staff?.reload}
                    previewPlayers={preview?.rosters[row.address]}
                  />
                </li>
              );
            const address = serverAddress(row);
            return (
              <li key={address} className="min-w-0">
                <ServerRow
                  server={row}
                  eager={index < 2}
                  previewPlayers={preview?.rosters[address]}
                />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-text-muted p-4 text-sm">
          {whitelist
            ? "No whitelist server has checked in during the last day."
            : staff && staff.servers.length === 0
              ? "No server has sent a heartbeat or been listed yet."
              : "No public server has checked in during the last day."}
        </p>
      )}
    </section>
  );
}
