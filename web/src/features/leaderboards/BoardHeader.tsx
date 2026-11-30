// The visible heading and size of the selected leaderboard.
export function BoardHeader({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <header className="flex flex-col gap-1">
      <h1 className="font-display text-2xl font-bold @xl:text-3xl">{title}</h1>
      {description && (
        <p className="text-text-muted text-sm tabular-nums">{description}</p>
      )}
    </header>
  );
}
