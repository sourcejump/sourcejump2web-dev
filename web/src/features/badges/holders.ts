// How many players have a badge, as the badge pages write it.

/** "1,240 players · 25.8%": the share of players with a 2.0 run, to one place below 10%. */
export function holdersLine(holders: number, players: number): string {
  const count = `${holders.toLocaleString("en")} ${holders === 1 ? "player" : "players"}`;
  if (players <= 0) return count;
  const share = (holders / players) * 100;
  const shown =
    holders > 0 && share < 0.1
      ? "under 0.1%"
      : `${share.toFixed(share < 10 ? 1 : 0)}%`;
  return `${count} · ${shown}`;
}
