// Provider fixtures cover roster filtering, live status, and expiry without Twitch credentials.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.fn<typeof fetch>();

function stream(login: string, overrides: Record<string, unknown> = {}) {
  return {
    user_login: login,
    user_name: login.toUpperCase(),
    type: "live",
    game_name: "Counter-Strike: Source",
    title: "bhop_example practice",
    tags: [],
    viewer_count: 12,
    ...overrides,
  };
}

function appToken(token = "test-token") {
  return Response.json({ access_token: token, expires_in: 3600 });
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  request.mockReset();
  vi.stubGlobal("fetch", request);
  vi.stubEnv("SJ_TWITCH_CLIENT_ID", "test-client");
  vi.stubEnv("SJ_TWITCH_CLIENT_SECRET", "test-secret");
  vi.stubEnv(
    "SJ_TWITCH_CHANNELS",
    " One, TWO, one, other_game, no_label offline negated sticky_tag bad/:url ",
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("live bhop channels", () => {
  it("skips the provider when the feature is unconfigured", async () => {
    vi.stubEnv("SJ_TWITCH_CLIENT_SECRET", "");
    const { liveBhopStreams } = await import("./streams");
    expect(await liveBhopStreams()).toEqual([]);
    expect(request).not.toHaveBeenCalled();
  });

  it("offers placeholder streams for the demo view", async () => {
    const { demoStreams } = await import("./streams");
    expect(demoStreams.length).toBeGreaterThan(3);
    expect(new Set(demoStreams.map(({ login }) => login)).size).toBe(
      demoStreams.length,
    );
    expect(demoStreams).toEqual(
      [...demoStreams].sort((a, b) => b.viewers - a.viewers),
    );
  });

  it("checks just the roster and shows confirmed CS:S bhop streams by viewer count", async () => {
    request.mockResolvedValueOnce(appToken()).mockResolvedValueOnce(
      Response.json({
        data: [
          stream("one"),
          stream("two", {
            title: "Practice",
            tags: ["BunnyHopping"],
            viewer_count: 45,
          }),
          stream("two", {
            title: "Practice",
            tags: ["BunnyHopping"],
            viewer_count: 45,
          }),
          stream("other_game", { game_name: "Counter-Strike 2" }),
          stream("no_label", { title: "Dust 2 matchmaking" }),
          stream("offline", { type: "" }),
          stream("negated", { title: "Surf only tonight, no bhop" }),
          stream("sticky_tag", { title: "Surf practice", tags: ["bhop"] }),
          stream("unlisted"),
          null,
        ],
      }),
    );
    request.mockResolvedValueOnce(
      Response.json({
        data: [
          {
            login: "two",
            profile_image_url: "https://static-cdn.jtvnw.net/two.png",
          },
          { login: "one", profile_image_url: "https://example.com/one.png" },
        ],
      }),
    );
    const { liveBhopStreams } = await import("./streams");

    expect(await liveBhopStreams()).toEqual([
      {
        login: "two",
        name: "TWO",
        viewers: 45,
        avatar: "https://static-cdn.jtvnw.net/two.png",
      },
      { login: "one", name: "ONE", viewers: 12 },
    ]);
    expect(request.mock.calls[0]?.[0]).toBe(
      "https://id.twitch.tv/oauth2/token",
    );
    expect(request.mock.calls[0]?.[1]?.body).toBeInstanceOf(URLSearchParams);
    const [url, params] = request.mock.calls[1]!;
    const endpoint = new URL(String(url));
    expect(endpoint.origin + endpoint.pathname).toBe(
      "https://api.twitch.tv/helix/streams",
    );
    expect(endpoint.searchParams.getAll("user_login")).toEqual([
      "one",
      "two",
      "other_game",
      "no_label",
      "offline",
      "negated",
      "sticky_tag",
    ]);
    expect(params?.headers).toEqual({
      "Client-Id": "test-client",
      Authorization: "Bearer test-token",
    });
  });

  it("shares refreshes, reuses the app token and retires streams when they go offline", async () => {
    request
      .mockResolvedValueOnce(appToken())
      .mockResolvedValueOnce(Response.json({ data: [stream("one")] }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ data: [] }));
    const { liveBhopStreams } = await import("./streams");

    const [first, second] = await Promise.all([
      liveBhopStreams(),
      liveBhopStreams(),
    ]);
    expect(first).toHaveLength(1);
    expect(second).toEqual(first);
    vi.advanceTimersByTime(59_000);
    expect(await liveBhopStreams()).toEqual(first);
    expect(request).toHaveBeenCalledTimes(3);
    vi.advanceTimersByTime(1_000);
    expect(await liveBhopStreams()).toEqual([]);
    expect(request).toHaveBeenCalledTimes(4);
  });

  it("replaces a rejected token once and hides the strip while the provider fails", async () => {
    request
      .mockResolvedValueOnce(appToken())
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(appToken("new-token"))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(appToken("recovered-token"))
      .mockResolvedValueOnce(Response.json({ data: [stream("one")] }));
    const { liveBhopStreams } = await import("./streams");

    expect(await liveBhopStreams()).toEqual([]);
    expect(await liveBhopStreams()).toEqual([]);
    expect(request).toHaveBeenCalledTimes(4);
    vi.advanceTimersByTime(15_000);
    expect(await liveBhopStreams()).toHaveLength(1);
    expect(request).toHaveBeenCalledTimes(7);
  });
});
