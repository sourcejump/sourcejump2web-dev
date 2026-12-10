# Server activity

`GET /v1/servers/activity?range=day|week|month|year` returns completed 20-minute, 2-hour, 8-hour or UTC-day buckets. Each point has `at` (bucket start), `servers` (listed servers that reported) and `players` (sum of their average player counts, as before).

`peak_players` is the highest observed simultaneous total of human players across listed servers. A sample sums each server's latest heartbeat within 15 minutes. The day, week and month ranges sample every five minutes from `server_heartbeat_log` (30-day retention). The year reads daily peaks kept at each heartbeat for 400 days. Empty buckets within recorded peak history read as zero. Earlier days return `null` and the chart leaves them out.

## API deployment

Deploy the updated API with [the normal API deployment](deploy.md). Startup applies `0062_server_activity_peaks.sql` and backfills daily peaks from the retained heartbeat log at five-minute intervals. Older daily averages cannot recover peaks. The game plugin continues sending the same heartbeats.

The web preview uses average counts until its API returns `peak_players`. After API deployment, check that `/v1/servers/activity?range=day` returns numeric `peak_players` in `points`, and that `range=year` returns `null` for days before the available peak history.
