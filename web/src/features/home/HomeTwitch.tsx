// Twitch rows in the desktop rail and on the homepage when the rail is unavailable.
import { connection } from "next/server";
import { demoStreams, liveBhopStreams } from "@/features/twitch/streams";
import { TwitchRows } from "./TwitchRows";

export async function RailTwitch() {
  await connection();
  return (
    <TwitchRows
      streams={await liveBhopStreams()}
      rail
      demoStreams={demoStreams}
    />
  );
}

export async function HomeTwitch({ demo = false }: { demo?: boolean }) {
  return <TwitchRows streams={demo ? demoStreams : await liveBhopStreams()} />;
}
