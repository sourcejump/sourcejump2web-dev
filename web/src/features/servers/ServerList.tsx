import { connection } from "next/server";
import { api } from "@/api/client";
import { ServerActivity } from "./ServerActivity";
import { serverPreview } from "./serverPreview";
import { ServerRows } from "./ServerRows";

export async function ServerList({ mock }: { mock: boolean }) {
  await connection();
  if (mock) {
    const { servers, activity, preview } = serverPreview();
    return (
      <>
        <ServerActivity
          activity={activity}
          servers={servers}
          snapshotLabel="Sample snapshot"
        />
        <ServerRows servers={servers} preview={preview} />
      </>
    );
  }

  const [result, day, week, month, year] = await Promise.all([
    api.GET("/v1/servers").catch(() => undefined),
    ...(["day", "week", "month", "year"] as const).map((range) =>
      api
        .GET("/v1/servers/activity", { params: { query: { range } } })
        .catch(() => undefined),
    ),
  ]);
  const servers = result?.data?.servers;
  if (!servers) {
    return (
      <p className="text-text-muted p-4 text-sm">
        Servers couldn&apos;t be loaded. Try again in a moment.
      </p>
    );
  }

  return (
    <>
      <ServerActivity
        activity={{
          day: day?.data,
          week: week?.data,
          month: month?.data,
          year: year?.data,
        }}
        servers={servers}
      />
      <ServerRows servers={servers} />
    </>
  );
}
