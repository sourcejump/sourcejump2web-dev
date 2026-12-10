import { describe, expect, it } from "vitest";
import { holdersLine } from "./holders";

describe("holdersLine", () => {
  it("counts holders and their share of players", () => {
    expect(holdersLine(1240, 4812)).toBe("1,240 players · 26%");
    expect(holdersLine(38, 4812)).toBe("38 players · 0.8%");
    expect(holdersLine(1, 30059)).toBe("1 player · under 0.1%");
    expect(holdersLine(0, 30059)).toBe("0 players · 0.0%");
  });

  it("leaves the share out before players are counted", () => {
    expect(holdersLine(3, 0)).toBe("3 players");
  });
});
