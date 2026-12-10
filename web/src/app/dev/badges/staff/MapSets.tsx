"use client";
// Map sets, on the badges page's Manage view: the list, and the editor for one set (name, description, its
// maps: search and add, remove). Plus the map page's Manage section listing the sets a map is in.
import { Pencil, Plus, Search, X } from "lucide-react";
import { type CSSProperties, useState } from "react";
import { Button } from "@/ui/Button";
import { Card, Label } from "@/ui/Card";
import { Dialog } from "@/ui/Dialog";
import { DividedList } from "@/ui/Divided";
import { Input } from "@/ui/Input";
import { Select } from "@/ui/Select";
import { Textarea } from "@/ui/Textarea";
import { requirements } from "./mockRule";
import { type MockMapSet, mapSets, maps, staffBadges } from "./mockStaff";

/** Badges whose rule names the set, anywhere in it. */
function badgesUsing(set: MockMapSet) {
  return staffBadges.filter((b) =>
    JSON.stringify(b.rule).includes(`"set_id":${set.id}`),
  );
}

export function MapSetsCard({ onEdit }: { onEdit: (set: MockMapSet) => void }) {
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Label>Map sets</Label>
          <p className="text-text-muted text-sm">
            Named lists of maps that badges can be about.
          </p>
        </div>
        <Button onClick={() => onEdit({ id: 0, name: "", maps: [] })} size="sm">
          <Plus aria-hidden />
          New set
        </Button>
      </div>
      <DividedList>
        {mapSets.map((set) => {
          const used = badgesUsing(set);
          return (
            <li key={set.id} className="flex items-center gap-4 py-3">
              <div className="flex min-w-0 grow flex-col gap-0.5">
                <span className="font-bold">{set.name}</span>
                <span className="text-text-muted text-sm">
                  {set.maps.length} maps
                  {used.length > 0 &&
                    ` · used by ${used.map((b) => b.name).join(", ")}`}
                </span>
              </div>
              <Button variant="ghost" size="sm" onClick={() => onEdit(set)}>
                <Pencil aria-hidden />
                Edit
              </Button>
            </li>
          );
        })}
      </DividedList>
    </Card>
  );
}

export function MapSetDialog({
  set,
  onClose,
}: {
  set?: MockMapSet;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={set != null}
      onClose={onClose}
      title={set?.id ? `Edit ${set.name}` : "New map set"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={onClose}>
            {set?.id ? "Save" : "Create set"}
          </Button>
        </>
      }
    >
      {set && <MapSetForm key={set.id} set={set} />}
    </Dialog>
  );
}

function MapSetForm({ set }: { set: MockMapSet }) {
  const [name, setName] = useState(set.name);
  const [description, setDescription] = useState(set.description ?? "");
  const [inSet, setInSet] = useState(set.maps);
  const [query, setQuery] = useState("");
  const [added, setAdded] = useState<string[]>([]);
  const results = query.trim()
    ? maps
        .filter((m) => m.name.includes(query.trim()) && !inSet.includes(m.name))
        .slice(0, 6)
    : [];
  const used = badgesUsing(set);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label htmlFor="set-name" className="text-text-muted text-xs font-bold">
          Name
        </label>
        <Input
          id="set-name"
          data-autofocus
          maxLength={60}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1">
        <label
          htmlFor="set-description"
          className="text-text-muted text-xs font-bold"
        >
          Description (optional)
        </label>
        <Textarea
          id="set-description"
          size="sm"
          maxLength={300}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-text-muted text-xs font-bold">
          Maps ({inSet.length})
        </span>
        <Input
          icon={Search}
          aria-label="Search maps to add"
          placeholder="Search maps to add"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {results.length > 0 && (
          <ul className="border-border flex flex-col rounded-md border">
            {results.map((map) => (
              <li
                key={map.id}
                className="border-border flex items-center justify-between gap-3 border-b px-3 py-1.5 last:border-b-0"
              >
                <span className="text-sm">{map.name}</span>
                <Button
                  variant="soft"
                  size="xs"
                  onClick={() => {
                    setInSet([...inSet, map.name].sort());
                    setAdded([...added, map.name]);
                  }}
                >
                  <Plus aria-hidden />
                  Add
                </Button>
              </li>
            ))}
          </ul>
        )}
        <ul className="flex flex-wrap gap-1.5">
          {inSet.map((map, index) => (
            <li
              key={map}
              className={
                added.includes(map)
                  ? "motion-enter border-accent/60 bg-accent-soft flex h-7 items-center gap-1 rounded-md border pr-1 pl-2.5 text-sm"
                  : "border-border bg-bg flex h-7 items-center gap-1 rounded-md border pr-1 pl-2.5 text-sm"
              }
              style={{ "--motion-delay": `${index * 10}ms` } as CSSProperties}
            >
              {map}
              <button
                type="button"
                aria-label={`Remove ${map}`}
                onClick={() => setInSet(inSet.filter((m) => m !== map))}
                className="text-text-subtle hover:text-text hover:bg-surface-raised focus-visible:outline-accent rounded-sm p-0.5 focus-visible:outline-2"
              >
                <X aria-hidden className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      </div>

      {used.length > 0 && (
        <div className="bg-bg border-border flex flex-col gap-1 rounded-md border p-3 text-sm">
          <span className="text-text-muted text-xs font-bold">
            Badges about this set
          </span>
          <ul className="flex flex-col gap-0.5">
            {used.map((badge) => (
              <li key={badge.id}>
                <span className="font-bold">{badge.name}</span>
                <span className="text-text-muted">
                  {" "}
                  · {requirements(badge.rule)}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-text-subtle text-xs">
            A change can award them to more players. Nobody loses a badge they
            have.
          </p>
        </div>
      )}
    </div>
  );
}

/** The map page's Manage section: the sets this map is in, and adding it to another. */
export function MapPageSets({ map }: { map: string }) {
  const [sets, setSets] = useState(
    mapSets.filter((s) => s.maps.includes(map)).map((s) => s.id),
  );
  const others = mapSets.filter((s) => !sets.includes(s.id));
  const [choice, setChoice] = useState(others[0]?.id ?? 0);
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Label>Map sets</Label>
        <p className="text-text-muted text-sm">
          The sets {map} is in. Badges about a set count its maps as they are
          now.
        </p>
      </div>
      <DividedList>
        {sets.map((id) => {
          const set = mapSets.find((s) => s.id === id)!;
          return (
            <li key={id} className="motion-enter flex items-center gap-4 py-3">
              <span className="grow">
                <span className="font-bold">{set.name}</span>
                <span className="text-text-muted text-sm">
                  {" "}
                  · {set.maps.length} maps
                </span>
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSets(sets.filter((s) => s !== id))}
              >
                Remove from set
              </Button>
            </li>
          );
        })}
      </DividedList>
      {others.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Map set"
            value={choice}
            onChange={(event) => setChoice(Number(event.target.value))}
            className="w-56"
          >
            {others.map((set) => (
              <option key={set.id} value={set.id}>
                {set.name}
              </option>
            ))}
          </Select>
          <Button
            onClick={() => {
              setSets([...sets, choice]);
              setChoice(others.find((s) => s.id !== choice)?.id ?? 0);
            }}
          >
            <Plus aria-hidden />
            Add to set
          </Button>
        </div>
      )}
    </Card>
  );
}
