// Checks which channels from the community roster are currently streaming CS:S bhop.
export interface TwitchStream {
  login: string;
  name: string;
  viewers: number;
  avatar?: string;
}

const LOGIN = /^[a-z0-9_]{1,25}$/;
const DEFAULT_CHANNELS = [
  "hw_wk",
  "x_bhop",
  "parzbhop",
  "Jehoshaphatgc",
  "brylinbhops",
  "krakoonity",
  "benlol_l",
  "tydo___",
  "zasbu",
  "tele4",
  "edgepulse",
  "plarbhop",
  "biggest_michael",
  "forestbhop",
];
/** Placeholder streams for `/?twitch=demo`, so the section can be reviewed without Twitch credentials. */
export const demoStreams: TwitchStream[] = [
  { login: "x_bhop", name: "x_bhop", viewers: 132 },
  { login: "parzbhop", name: "parzbhop", viewers: 64 },
  { login: "zasbu", name: "zasbu", viewers: 31 },
  { login: "hw_wk", name: "hw_wk", viewers: 12 },
  { login: "forestbhop", name: "forestbhop", viewers: 7 },
];
const BHOP = /(?:^|[^a-z0-9])(?:bhop|bunny[ -]?hop(?:ping)?)(?![a-z0-9])/i;
const NO_BHOP =
  /\b(?:no|without) (?:more )?(?:bhop|bunny[ -]?hop(?:ping)?)(?![a-z0-9])/i;
const OTHER_MODE = /\b(?:surf(?:ing)?|kz|matchmaking|deathmatch|retakes?)\b/i;
const STREAM_LIFETIME = 60_000;
const FAILURE_RETRY = 15_000;

let token: { value: string; expires: number } | undefined;
let snapshot: { streams: TwitchStream[]; expires: number } | undefined;
let pending: Promise<TwitchStream[]> | undefined;

export async function liveBhopStreams(): Promise<TwitchStream[]> {
  const clientId = process.env.SJ_TWITCH_CLIENT_ID?.trim();
  const secret = process.env.SJ_TWITCH_CLIENT_SECRET?.trim();
  const roster = new Set(
    (process.env.SJ_TWITCH_CHANNELS ?? DEFAULT_CHANNELS.join(","))
      .toLowerCase()
      .split(/[\s,]+/)
      .filter((login) => LOGIN.test(login)),
  );
  if (!clientId || !secret || roster.size === 0 || roster.size > 100) return [];

  if (snapshot && Date.now() < snapshot.expires) return snapshot.streams;

  // Share a refresh across concurrent visits, and drop the live state on provider failure.
  pending ??= fetchStreams(clientId, secret, roster)
    .then((streams) => {
      snapshot = { streams, expires: Date.now() + STREAM_LIFETIME };
      return streams;
    })
    .catch(() => {
      snapshot = { streams: [], expires: Date.now() + FAILURE_RETRY };
      return [];
    })
    .finally(() => {
      pending = undefined;
    });
  return pending;
}

async function appToken(clientId: string, secret: string): Promise<string> {
  if (token && Date.now() < token.expires) return token.value;

  const response = await fetch("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: secret,
      grant_type: "client_credentials",
    }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(2_000),
  });
  if (!response.ok) throw new Error("Twitch app authentication failed");
  const data = (await response.json()) as Record<string, unknown> | null;
  if (
    typeof data?.access_token !== "string" ||
    !data.access_token ||
    typeof data.expires_in !== "number" ||
    !Number.isFinite(data.expires_in)
  ) {
    throw new Error("Twitch returned an invalid app token");
  }
  token = {
    value: data.access_token,
    expires: Date.now() + Math.max(0, data.expires_in - 60) * 1_000,
  };
  return token.value;
}

async function fetchStreams(
  clientId: string,
  secret: string,
  roster: ReadonlySet<string>,
): Promise<TwitchStream[]> {
  const url = new URL("https://api.twitch.tv/helix/streams");
  for (const login of roster) url.searchParams.append("user_login", login);
  url.searchParams.set("first", "100");

  async function request() {
    return fetch(url, {
      headers: {
        "Client-Id": clientId,
        Authorization: `Bearer ${await appToken(clientId, secret)}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(2_000),
    });
  }

  let response = await request();
  if (response.status === 401) {
    token = undefined;
    response = await request();
    if (response.status === 401) token = undefined;
  }
  if (!response.ok) throw new Error("Twitch live status unavailable");

  const payload = (await response.json()) as { data?: unknown } | null;
  if (!Array.isArray(payload?.data)) throw new Error("Invalid Twitch streams");
  const streams = new Map<string, TwitchStream>();
  for (const entry of payload.data as unknown[]) {
    if (typeof entry !== "object" || entry === null) continue;
    const stream = entry as Record<string, unknown>;
    const login = stream.user_login;
    const viewers = stream.viewer_count;
    if (
      typeof login !== "string" ||
      !roster.has(login) ||
      stream.type !== "live" ||
      stream.game_name !== "Counter-Strike: Source" ||
      !isBhop(stream.title, stream.tags) ||
      typeof viewers !== "number" ||
      !Number.isSafeInteger(viewers) ||
      viewers < 0
    ) {
      continue;
    }
    streams.set(login, {
      login,
      name:
        typeof stream.user_name === "string" && stream.user_name.trim()
          ? stream.user_name.trim()
          : login,
      viewers,
    });
  }
  if (streams.size > 0) {
    await addAvatars(streams, clientId, secret).catch(() => {
      // Live channels still render with initials if profile lookups fail.
    });
  }

  return [...streams.values()].sort(
    (a, b) => b.viewers - a.viewers || a.login.localeCompare(b.login),
  );
}

async function addAvatars(
  streams: Map<string, TwitchStream>,
  clientId: string,
  secret: string,
) {
  const url = new URL("https://api.twitch.tv/helix/users");
  for (const login of streams.keys()) url.searchParams.append("login", login);

  const response = await fetch(url, {
    headers: {
      "Client-Id": clientId,
      Authorization: `Bearer ${await appToken(clientId, secret)}`,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(2_000),
  });
  if (!response.ok) return;

  const payload = (await response.json()) as { data?: unknown } | null;
  if (!Array.isArray(payload?.data)) return;
  for (const entry of payload.data as unknown[]) {
    if (typeof entry !== "object" || entry === null) continue;
    const { login, profile_image_url } = entry as Record<string, unknown>;
    if (
      typeof login !== "string" ||
      typeof profile_image_url !== "string" ||
      !profile_image_url.startsWith("https://static-cdn.jtvnw.net/")
    )
      continue;

    const stream = streams.get(login);
    if (stream) stream.avatar = profile_image_url;
  }
}

function isBhop(title: unknown, tags: unknown): boolean {
  if (typeof title === "string") {
    if (NO_BHOP.test(title)) return false;
    if (BHOP.test(title)) return true;
    // Twitch tags can carry over from an earlier broadcast.
    if (OTHER_MODE.test(title)) return false;
  }
  return (
    Array.isArray(tags) &&
    tags.some((tag: unknown) => typeof tag === "string" && BHOP.test(tag))
  );
}
