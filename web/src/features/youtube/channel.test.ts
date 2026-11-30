// Chapter data from the SourceJump channel links maps and playback offsets on the home page.
import { expect, test } from "vitest";
import { chapters } from "./channel";

test("parses run chapters without mistaking intro and transition titles for runs", () => {
  expect(
    chapters(
      "Feature notes\n0:00 Intro\n02:09 bhop_forest - 33.817 - Runner - Sideways\n1:03:05 Transition",
    ),
  ).toEqual([
    { seconds: 0, stamp: "0:00", title: "Intro" },
    {
      seconds: 129,
      stamp: "02:09",
      title: "bhop_forest in 33.817 by Runner",
      map: "bhop_forest",
      time: "33.817",
      player: "Runner",
      note: "Sideways",
    },
    { seconds: 3785, stamp: "1:03:05", title: "Transition" },
  ]);
});
