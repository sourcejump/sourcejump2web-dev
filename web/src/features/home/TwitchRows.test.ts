import { afterEach, expect, test, vi } from "vitest";
import { liveBhopStreams } from "@/features/twitch/streams";
import { TwitchRows } from "./TwitchRows";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/features/twitch/streams", () => ({ liveBhopStreams: vi.fn() }));
vi.mock("@/ui/Avatar", () => ({ Avatar: () => null }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

test("production hides the Home and sidebar sections when nobody is live", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("SJ_SITE_URL", "https://sourcejump.net");
  vi.stubEnv("SJ_API_URL", "http://127.0.0.1:8080");
  vi.mocked(liveBhopStreams).mockResolvedValue([]);

  expect(await TwitchRows({})).toBeNull();
  expect(await TwitchRows({ rail: true })).toBeNull();
});

test("beta shows example channels without requesting live data", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("SJ_SITE_URL", "https://beta.sourcejump.net");
  expect(await TwitchRows({})).not.toBeNull();
  expect(liveBhopStreams).not.toHaveBeenCalled();
});
