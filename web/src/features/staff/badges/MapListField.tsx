"use client";
// A rule's "list of maps", picked and edited right in the badge editor (lead, 2026-12-09): choose a saved list
// or start a new one, then add and take out maps. A list is saved as a map set, so badges sharing one stay in
// step: a change applies to each of them, and nobody loses a badge they have. Changes are sent as maps added and
// taken out, so two staff editing one list at once both keep theirs.
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { api, type Schemas } from "@/api/client";
import { Button } from "@/ui/Button";
import { Input } from "@/ui/Input";
import { Select } from "@/ui/Select";
import { useStaffAction } from "../useStaffAction";
import { MapPicker } from "./MapPicker";

type MapList = Schemas["MapSet"];

export function MapListField({
  listId,
  lists,
  badgeName,
  onChange,
}: {
  /** The chosen list; 0 for none yet. */
  listId: number;
  lists: MapList[];
  /** The badge being edited, left out of "also used by" and offered as a new list's name. */
  badgeName: string;
  onChange: (listId: number) => void;
}) {
  const chosen = lists.find((list) => list.id === listId);
  // Lists no badge uses any more (their badges changed rule) only clutter the choice; the chosen one stays.
  const offered = lists.filter(
    (list) => list.badges.length > 0 || list.id === listId,
  );
  const [making, setMaking] = useState(false);
  return making || offered.length === 0 ? (
    <NewList
      lists={lists}
      badgeName={badgeName}
      onMade={(id) => {
        setMaking(false);
        onChange(id);
      }}
      onCancel={offered.length > 0 ? () => setMaking(false) : undefined}
    />
  ) : (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Select
          aria-label="List of maps"
          className="grow"
          value={chosen?.id ?? 0}
          onChange={(event) => onChange(Number(event.target.value))}
        >
          {!chosen && (
            <option value={0} disabled>
              Choose a saved list
            </option>
          )}
          {offered.map((list) => (
            <option key={list.id} value={list.id}>
              {list.name}
            </option>
          ))}
        </Select>
        <Button size="sm" onClick={() => setMaking(true)}>
          <Plus aria-hidden />
          New list
        </Button>
      </div>
      {chosen && (
        <SavedList key={chosen.id} list={chosen} badgeName={badgeName} />
      )}
    </div>
  );
}

/** A saved list's maps: adding or taking one out saves at once. */
function SavedList({ list, badgeName }: { list: MapList; badgeName: string }) {
  const action = useStaffAction();
  const others = list.badges.filter((name) => name !== badgeName);
  const change = (add: string[], remove: string[]) =>
    action.run(
      () =>
        api.PUT("/v1/staff/map-sets/{id}", {
          params: { path: { id: list.id } },
          body: {
            name: list.name,
            description: list.description ?? null,
            add,
            remove,
          },
        }),
      "The list couldn't be changed. Try again.",
    );
  return (
    <div className="flex flex-col gap-2">
      <MapPicker
        label="Search maps to add"
        pickLabel="Add"
        exclude={list.maps}
        onPick={(map) => void change([map.name], [])}
      />
      <MapChips
        maps={list.maps}
        onRemove={(map) => void change([], [map])}
        disabled={action.busy}
      />
      {action.error && <p className="text-danger text-sm">{action.error}</p>}
      {others.length > 0 && (
        <p className="text-text-muted text-sm">
          Also used by {others.join(", ")}: a change here applies there too.
          Nobody loses a badge they have.
        </p>
      )}
    </div>
  );
}

/** A new list: a name (the badge's, to start) and its maps, saved together. */
function NewList({
  lists,
  badgeName,
  onMade,
  onCancel,
}: {
  lists: MapList[];
  badgeName: string;
  onMade: (id: number) => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(
    lists.some((list) => list.name.toLowerCase() === badgeName.toLowerCase())
      ? ""
      : badgeName,
  );
  const [maps, setMaps] = useState<string[]>([]);
  const action = useStaffAction();

  async function make() {
    const made = await action.run(
      () =>
        api.POST("/v1/staff/map-sets", {
          body: { name: name.trim(), description: null, maps },
        }),
      "The list couldn't be saved. Try again.",
    );
    if (made && made !== true) onMade(made.id);
  }

  return (
    <div className="border-border flex flex-col gap-2 rounded-md border p-3">
      <Input
        aria-label="List name"
        placeholder="Name the list, e.g. Old school"
        maxLength={60}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <MapPicker
        label="Search maps to add"
        pickLabel="Add"
        exclude={maps}
        onPick={(map) => setMaps([...maps, map.name].sort())}
      />
      <MapChips
        maps={maps}
        onRemove={(map) => setMaps(maps.filter((m) => m !== map))}
      />
      {action.error && <p className="text-danger text-sm">{action.error}</p>}
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button
          size="sm"
          variant="primary"
          disabled={!name.trim() || maps.length === 0 || action.busy}
          onClick={() => void make()}
        >
          {action.busy ? "Saving…" : "Save list"}
        </Button>
      </div>
    </div>
  );
}

function MapChips({
  maps,
  onRemove,
  disabled = false,
}: {
  maps: string[];
  onRemove: (map: string) => void;
  disabled?: boolean;
}) {
  if (maps.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {maps.map((map) => (
        <li
          key={map}
          className="border-border bg-bg motion-enter flex h-7 items-center gap-1 rounded-md border pr-1 pl-2.5 text-sm"
        >
          {map}
          <button
            type="button"
            aria-label={`Take out ${map}`}
            disabled={disabled}
            onClick={() => onRemove(map)}
            className="text-text-subtle hover:text-text hover:bg-surface-raised focus-visible:outline-accent rounded-sm p-0.5 focus-visible:outline-2 disabled:opacity-50"
          >
            <X aria-hidden className="size-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}
