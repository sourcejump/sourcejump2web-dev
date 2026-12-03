import { expect, test } from "vitest";
import { displayStyleOrder } from "./styleOrder";

test("only Autosync moves and lands immediately after Normal", () => {
  expect(displayStyleOrder(["normal", "scroll", "autosync", "sw"])).toEqual([
    "normal",
    "autosync",
    "scroll",
    "sw",
  ]);
  expect(displayStyleOrder(["autosync", "scroll", "normal", "sw"])).toEqual([
    "scroll",
    "normal",
    "autosync",
    "sw",
  ]);
  expect(displayStyleOrder(["scroll", "autosync"])).toEqual([
    "scroll",
    "autosync",
  ]);
});
