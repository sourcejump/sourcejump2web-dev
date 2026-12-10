// The badges page's Manage view (`manage_badges`): every badge with its rule and holders, and the editor,
// awards, retiring and deleting from there (map lists are made in the editor); the categories; and the staff log
// about badges.
import { api } from "@/api/client";
import { Link } from "@/ui/Link";
import { Card, Label } from "@/ui/Card";
import { DividedList } from "@/ui/Divided";
import { LogEntry } from "../LogEntry";
import { ReadFailure } from "../ReadFailure";
import { readAsStaff } from "../staffApi";
import { BadgeTable } from "./BadgeTable";
import { Categories } from "./Categories";

export async function ManageBadges() {
  const [badges, sets, log] = await Promise.all([
    readAsStaff((headers) => api.GET("/v1/staff/badges", { headers })),
    readAsStaff((headers) => api.GET("/v1/staff/map-sets", { headers })),
    readAsStaff((headers) =>
      api.GET("/v1/staff/log", {
        params: { query: { kind: "badges" } },
        headers,
      }),
    ),
  ]);
  if (!("data" in badges)) return <ReadFailure failure={badges} />;
  if (!("data" in sets)) return <ReadFailure failure={sets} />;

  return (
    <>
      <BadgeTable data={badges.data} sets={sets.data} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Categories categories={badges.data.categories} />
      </div>
      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div className="flex flex-col gap-1">
            <Label>Staff log</Label>
            <p className="text-text-muted text-sm">
              Badges, awards, categories and map lists, newest first.
            </p>
          </div>
          <Link
            href="/staff?kind=badges"
            className="text-text-muted hover:text-accent text-sm"
          >
            All entries
          </Link>
        </div>
        {!("data" in log) ? (
          <ReadFailure failure={log} />
        ) : log.data.entries.length === 0 ? (
          <p className="text-text-muted text-sm">
            No staff action has been taken on badges.
          </p>
        ) : (
          <DividedList>
            {log.data.entries.slice(0, 20).map((entry) => (
              <LogEntry key={entry.id} entry={entry} />
            ))}
          </DividedList>
        )}
      </Card>
    </>
  );
}
