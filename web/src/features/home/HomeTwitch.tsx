import { Suspense } from "react";
import { TwitchRows } from "./TwitchRows";

export function RailTwitch() {
  return (
    <Suspense>
      <TwitchRows rail />
    </Suspense>
  );
}

export function HomeTwitch() {
  return (
    <Suspense>
      <TwitchRows />
    </Suspense>
  );
}
