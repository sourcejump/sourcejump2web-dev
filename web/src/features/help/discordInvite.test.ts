import { describe, expect, it } from "vitest";
import { parseDiscordInvite } from "./discordInvite";

describe("parseDiscordInvite", () => {
  it("reads Discord's public counts and server artwork, including a zero online count", () => {
    const icon = "cb2c94fee27c157485014f9e10d1ba26";
    const banner = "dc9c81c5f924532ffa3297de52a1084e";
    expect(
      parseDiscordInvite({
        guild: { id: "1234", name: "SourceJump", icon, banner },
        approximate_member_count: 20,
        approximate_presence_count: 0,
      }),
    ).toEqual({
      name: "SourceJump",
      icon: `https://cdn.discordapp.com/icons/1234/${icon}.webp?size=128`,
      banner: `https://cdn.discordapp.com/banners/1234/${banner}.webp?size=512`,
      members: 20,
      online: 0,
    });
  });

  it("omits missing or malformed fields without inventing counts", () => {
    const data = parseDiscordInvite({
      guild: {
        id: "1234",
        name: "SourceJump",
        icon: "../invalid",
      },
      approximate_member_count: "20",
      approximate_presence_count: -1,
    });

    expect(data?.name).toBe("SourceJump");
    expect(data?.icon).toBeUndefined();
    expect(data?.banner).toBeUndefined();
    expect(data?.members).toBeUndefined();
    expect(data?.online).toBeUndefined();
    expect(parseDiscordInvite({ guild: null })).toBeUndefined();
  });
});
