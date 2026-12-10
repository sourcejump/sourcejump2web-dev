// The badge dialog: picture, what it's for and how rare, how it was earned (by the viewer, or by the player
// whose profile it was opened from), its requirements with the maps involved and the viewer's own progress,
// and who earned it lately. The real one is deep-linkable (`?badge=<id>`), like the run dialog.
import { Check } from "lucide-react";
import { Avatar } from "@/ui/Avatar";
import { Button } from "@/ui/Button";
import { Label } from "@/ui/Card";
import { Dialog } from "@/ui/Dialog";
import { DividedList, DividedSection } from "@/ui/Divided";
import { Link } from "@/ui/Link";
import { BadgeArt, formatDate, ProgressBar } from "./BadgeArt";
import {
  holdersLine,
  type MockBadge,
  progress,
  recentHolders,
  type RequiredMap,
} from "./mockBadges";

/** Whose badge it is when opened from a profile that isn't the viewer's: their earning shows beside the viewer's progress. */
export interface Holder {
  name: string;
  earned: MockBadge["earned"];
}

export function BadgeDialog({
  badge,
  holder,
  onClose,
}: {
  badge: MockBadge | undefined;
  holder?: Holder;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={badge !== undefined}
      onClose={onClose}
      title={badge?.name ?? ""}
      footer={
        <Button variant="ghost" onClick={onClose}>
          Close
        </Button>
      }
    >
      {badge && <BadgeDetails badge={badge} holder={holder} />}
    </Dialog>
  );
}

function BadgeDetails({
  badge,
  holder,
}: {
  badge: MockBadge;
  holder?: Holder;
}) {
  const r = badge.requirement;
  const counted = progress(badge);
  const shownEarned = holder?.earned ?? badge.earned;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-5">
        <BadgeArt
          badge={badge}
          faded={!shownEarned}
          className="motion-enter size-28"
        />
        <div className="flex min-w-0 flex-col gap-1.5">
          <p>{badge.description}</p>
          <p className="text-text-muted text-sm tabular-nums">
            {badge.category} · {holdersLine(badge)}
          </p>
          {badge.retired && (
            <p className="text-text-subtle text-sm">
              Retired: it can no longer be earned.
            </p>
          )}
        </div>
      </div>

      <Earned earned={shownEarned} who={holder?.name} />

      {r.kind !== "manual" && (
        <section className="flex flex-col gap-3">
          <Label>Requirements</Label>
          <p>{r.text}</p>
          {counted && !badge.earned && (
            <div className="flex items-center gap-3">
              <span className="text-text-muted text-sm">
                {holder ? "You" : "Progress"}
              </span>
              <ProgressBar
                done={counted.done}
                total={counted.total}
                className="grow"
              />
              <span className="text-text-muted text-sm tabular-nums">
                {counted.done} / {counted.total}
              </span>
            </div>
          )}
          {holder && badge.earned && (
            <p className="text-success text-sm">You have it too.</p>
          )}
          {r.kind === "maps" && <RequiredMaps maps={r.maps} />}
          {r.kind === "styles" && (
            <RequiredStyles map={r.map} styles={r.styles} />
          )}
          {r.kind === "maps" && r.total && (
            <p className="text-text-muted text-sm">
              Your best total: <span className="text-text">{r.total}</span>
            </p>
          )}
          {r.kind === "tier" && (
            <p className="text-text-muted text-sm">
              {r.mapCount} maps are tier {r.tier}.{" "}
              <Link
                href="/maps"
                className="text-accent hover:text-accent-hover"
              >
                See them on the Maps page
              </Link>
            </p>
          )}
        </section>
      )}

      <DividedSection className="flex flex-col gap-3">
        <Label>Earned lately</Label>
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {recentHolders.map((p) => (
            <li key={p.name} className="flex items-center gap-2">
              <Avatar name={p.name} size="sm" />
              <Link href="/players" className="hover:text-accent">
                {p.name}
              </Link>
              <span className="text-text-subtle text-xs">
                {formatDate(p.date)}
              </span>
            </li>
          ))}
        </ul>
      </DividedSection>
    </div>
  );
}

/** A short list as rows; a long one (a map set) as a compact grid the dialog scrolls within. */
export function RequiredMaps({ maps }: { maps: RequiredMap[] }) {
  if (maps.length <= 6) {
    return (
      <DividedList className="border-border border-t text-sm">
        {maps.map((map) => (
          <li key={map.name} className="flex items-center gap-3 py-2">
            <Link href={`/maps/${map.name}`} className="hover:text-accent grow">
              {map.name}
            </Link>
            {map.finish ? (
              <span className="text-text-muted flex items-center gap-2 tabular-nums">
                {map.finish.style}
                <span className="text-text">{map.finish.time}</span>
                <Check className="text-success size-4" aria-label="Finished" />
              </span>
            ) : (
              <span className="text-text-subtle">Not yet</span>
            )}
          </li>
        ))}
      </DividedList>
    );
  }
  const sorted = [...maps].sort(
    (a, b) => Number(!!a.finish) - Number(!!b.finish),
  );
  return (
    <ul className="border-border grid max-h-64 grid-cols-2 gap-x-4 gap-y-1 overflow-y-auto rounded-md border p-3 text-sm">
      {sorted.map((map) => (
        <li key={map.name} className="flex min-w-0 items-center gap-2">
          {map.finish ? (
            <Check
              className="text-success size-3.5 shrink-0"
              aria-label="Finished"
            />
          ) : (
            <span className="bg-border-strong mx-1 size-1.5 shrink-0 rounded-full" />
          )}
          <Link
            href={`/maps/${map.name}`}
            className={
              map.finish
                ? "text-text-muted hover:text-accent truncate"
                : "hover:text-accent truncate"
            }
          >
            {map.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** One map on several styles: a row per style with the viewer's time on it. */
function RequiredStyles({
  map,
  styles,
}: {
  map: string;
  styles: { style: string; time?: string }[];
}) {
  return (
    <DividedList className="border-border border-t text-sm">
      {styles.map(({ style, time }) => (
        <li key={style} className="flex items-center gap-3 py-2">
          <Link href={`/maps/${map}`} className="hover:text-accent grow">
            {style}
          </Link>
          {time ? (
            <span className="flex items-center gap-2 tabular-nums">
              {time}
              <Check className="text-success size-4" aria-label="Finished" />
            </span>
          ) : (
            <span className="text-text-subtle">Not yet</span>
          )}
        </li>
      ))}
    </DividedList>
  );
}

/** How it was earned, as one line set off in a soft panel: the run that met the rule, or the staff award. */
function Earned({
  earned,
  who,
}: {
  earned: MockBadge["earned"];
  who?: string;
}) {
  if (!earned) {
    return null;
  }
  const subject = who ?? "You";
  return (
    <div className="bg-surface-raised motion-enter rounded-md px-4 py-3 text-sm">
      {"run" in earned ? (
        <p className="text-text-muted">
          {subject} earned it {formatDate(earned.date)} with{" "}
          <Link
            href={`/runs/${earned.run.id}`}
            className="text-text hover:text-accent tabular-nums"
          >
            {earned.run.map} · {earned.run.style} · {earned.run.time}
          </Link>
        </p>
      ) : (
        <p className="text-text-muted">
          Awarded to {who ?? "you"} {formatDate(earned.date)} by{" "}
          <span className="text-text">{earned.awardedBy}</span>: {earned.note}
        </p>
      )}
    </div>
  );
}
