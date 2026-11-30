"use client";

import { usePathname } from "next/navigation";
import { TwitchRows } from "./TwitchRows";

export function RailTwitch() {
  const pathname = usePathname();
  return pathname === "/" ? <TwitchRows rail /> : null;
}

export function HomeTwitch() {
  return <TwitchRows />;
}
