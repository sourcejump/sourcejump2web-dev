export function runMapHref(run: { map: string; style: string; track: number }) {
  const query = new URLSearchParams({ style: run.style });
  if (run.track > 0) query.set("track", String(run.track));
  return `/maps/${encodeURIComponent(run.map)}?${query}`;
}
