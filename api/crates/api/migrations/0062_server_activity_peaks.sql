CREATE TABLE server_activity_peaks (
    day date PRIMARY KEY,
    players integer NOT NULL CHECK (players >= 0)
);

-- A late heartbeat can still count for five minutes after the usual ten-minute interval.
CREATE FUNCTION server_activity_players_at(sample_at timestamptz)
RETURNS integer LANGUAGE sql STABLE AS $$
    SELECT coalesce(sum(latest.players), 0)::integer
    FROM (
        SELECT DISTINCT ON (h.ip, h.port) h.players
        FROM server_heartbeat_log h
        JOIN server_listings l ON l.ip = h.ip AND l.port = h.port
        WHERE h.received_at > sample_at - interval '15 minutes' AND h.received_at <= sample_at
        ORDER BY h.ip, h.port, h.received_at DESC
    ) latest
$$;

-- The remaining heartbeat log can recover observed peaks, but the older daily averages cannot.
INSERT INTO server_activity_peaks (day, players)
SELECT (sample.at AT TIME ZONE 'UTC')::date, max(server_activity_players_at(sample.at))
FROM generate_series(
    date_bin('5 minutes', (SELECT min(received_at) FROM server_heartbeat_log
                           WHERE received_at >= now() - interval '30 days'), TIMESTAMPTZ '2000-01-01'),
    now(), interval '5 minutes'
) AS sample(at)
GROUP BY 1;
