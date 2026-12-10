"use client";
// A badge's rule, built from dropdowns: maps, track, style and goal for a finish or record rule, "all of" and
// "one of" holding further rules, "made a map" and "awarded by staff". It covers every kind in the API's `rule.rs`. Whether a
// rule makes sense is the API's call: the editor's preview shows its reason, in the check's own words.
import { Plus, X } from "lucide-react";
import { type ReactNode, useId } from "react";
import type { Schemas } from "@/api/client";
import { Button } from "@/ui/Button";
import { classNames } from "@/ui/classNames";
import { Input } from "@/ui/Input";
import { Select } from "@/ui/Select";
import { MapListField } from "./MapListField";
import { MapPicker } from "./MapPicker";

export type Rule = Schemas["BadgeRule"];
type Maps = Schemas["RuleMaps"];
type Style = Schemas["RuleStyle"];
type Track = Schemas["RuleTrack"];
type Goal = Schemas["RuleGoal"];
type RecordRule = Extract<Rule, { kind: "record" }>;

/** As `rule.rs`'s MAX_DEPTH and MAX_PARTS. */
const MAX_DEPTH = 3;
const MAX_PARTS = 10;

/** What the dropdowns choose from. */
export interface RuleChoices {
  styles: Schemas["RankedStyle"][];
  /** Saved lists of maps (map sets), edited in place. */
  sets: Schemas["MapSet"][];
  /** The badge's name, offered as a new list's. */
  badgeName: string;
  /** Map names by ID, for maps rules already name and maps picked since. */
  mapNames: Map<number, string>;
  onMapPicked: (map: Schemas["MapRef"]) => void;
}

export const newFinish = (): Rule => ({
  kind: "finish",
  maps: { kind: "any" },
  style: { kind: "any" },
  track: { kind: "main" },
  goal: { kind: "one", under_ms: null },
});

export function RuleEditor({
  rule,
  onChange,
  choices,
  depth = 1,
  onRemove,
}: {
  rule: Rule;
  onChange: (rule: Rule) => void;
  choices: RuleChoices;
  depth?: number;
  onRemove?: () => void;
}) {
  const nested = depth > 1;
  return (
    <div
      className={classNames(
        "flex flex-col gap-3",
        nested && "border-border bg-bg/40 motion-enter rounded-md border p-3",
      )}
    >
      <div className="flex items-end gap-2">
        <Field label={nested ? "Part" : "Earned by"} className="grow">
          {(id) => (
            <Select
              id={id}
              value={rule.kind}
              onChange={(event) =>
                onChange(changeKind(rule, event.target.value as Rule["kind"]))
              }
            >
              <option value="finish">Finishing maps</option>
              <option value="record">World records</option>
              {depth < MAX_DEPTH && (
                <>
                  <option value="all">All of these</option>
                  <option value="any">One of these</option>
                </>
              )}
              {!nested && <option value="mapped">Made a map</option>}
              {!nested && <option value="manual">Awarded by staff</option>}
            </Select>
          )}
        </Field>
        {onRemove && (
          <Button
            variant="ghost"
            aria-label="Remove this part"
            onClick={onRemove}
          >
            <X aria-hidden />
          </Button>
        )}
      </div>

      {(rule.kind === "finish" || rule.kind === "record") && (
        <div className="grid gap-3 sm:grid-cols-2">
          <MapsField
            value={rule.maps}
            choices={choices}
            onChange={(maps) => onChange({ ...rule, maps })}
          />
          <TrackField
            value={rule.track}
            onChange={(track) => onChange({ ...rule, track })}
          />
          <StyleField
            value={rule.style}
            styles={choices.styles}
            onChange={(style) => onChange({ ...rule, style })}
          />
          {rule.kind === "finish" ? (
            <GoalField
              value={rule.goal}
              onChange={(goal) => onChange({ ...rule, goal })}
            />
          ) : (
            <RecordGoal rule={rule} onChange={onChange} />
          )}
        </div>
      )}

      {(rule.kind === "all" || rule.kind === "any") && (
        <div className="flex flex-col gap-2">
          {rule.rules.map((part, index) => (
            <RuleEditor
              key={index}
              rule={part}
              choices={choices}
              depth={depth + 1}
              onChange={(next) =>
                onChange({
                  ...rule,
                  rules: rule.rules.map((r, i) => (i === index ? next : r)),
                })
              }
              onRemove={() =>
                onChange({
                  ...rule,
                  rules: rule.rules.filter((_, i) => i !== index),
                })
              }
            />
          ))}
          <Button
            size="sm"
            className="self-start"
            disabled={rule.rules.length >= MAX_PARTS}
            onClick={() =>
              onChange({ ...rule, rules: [...rule.rules, newFinish()] })
            }
          >
            <Plus aria-hidden />
            Add a part
          </Button>
        </div>
      )}

      {rule.kind === "mapped" && (
        <div className="flex flex-col gap-2">
          <MapsField
            value={rule.maps}
            choices={choices}
            noTiers
            onChange={(maps) => onChange({ ...rule, maps })}
          />
          <p className="text-text-muted text-sm">
            Earned by the player staff name as a map&rsquo;s mapper on its
            Manage view. It stays if the mapper is changed later.
          </p>
        </div>
      )}

      {rule.kind === "manual" && (
        <p className="text-text-muted text-sm">
          Nobody earns it by playing. Staff award it from a player&rsquo;s
          Manage view, or to a list of players from the badge&rsquo;s Award
          button.
        </p>
      )}
    </div>
  );
}

/** Keeps what carries over (maps, style, track) when the kind changes. */
function changeKind(rule: Rule, kind: Rule["kind"]): Rule {
  if (kind === rule.kind) return rule;
  const kept =
    rule.kind === "finish" || rule.kind === "record"
      ? { maps: rule.maps, style: rule.style, track: rule.track }
      : rule.kind === "mapped"
        ? {
            maps: rule.maps,
            style: { kind: "any" } as Style,
            track: { kind: "main" } as Track,
          }
        : {
            maps: { kind: "any" } as Maps,
            style: { kind: "any" } as Style,
            track: { kind: "main" } as Track,
          };
  switch (kind) {
    case "finish":
      return { kind, ...kept, goal: { kind: "one", under_ms: null } };
    case "record":
      return { kind, ...kept, count: 1, when: "set" };
    case "all":
    case "any":
      return {
        kind,
        rules:
          rule.kind === "all" || rule.kind === "any"
            ? rule.rules
            : rule.kind === "manual" || rule.kind === "mapped"
              ? [newFinish(), newFinish()]
              : [rule, newFinish()],
      };
    case "mapped":
      return {
        kind,
        maps: kept.maps.kind === "tiers" ? { kind: "any" } : kept.maps,
      };
    case "manual":
      return { kind };
  }
}

function Field({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className={classNames("flex min-w-0 flex-col gap-1", className)}>
      <label htmlFor={id} className="text-text-muted text-xs font-bold">
        {label}
      </label>
      {children(id)}
    </div>
  );
}

/** A whole number from a field, or `fallback` while it's empty or not a number. */
function whole(text: string, fallback: number): number {
  const value = Number.parseInt(text, 10);
  return Number.isNaN(value) ? fallback : value;
}

function MapsField({
  value,
  choices,
  noTiers = false,
  onChange,
}: {
  value: Maps;
  choices: RuleChoices;
  noTiers?: boolean;
  onChange: (value: Maps) => void;
}) {
  return (
    <Field label="Maps">
      {(id) => (
        <div className="flex flex-col gap-2">
          <Select
            id={id}
            value={value.kind}
            onChange={(event) => {
              const kind = event.target.value as Maps["kind"];
              onChange(
                kind === "map"
                  ? { kind, map_id: 0 }
                  : kind === "set"
                    ? { kind, set_id: 0 }
                    : kind === "tiers"
                      ? { kind, min: 1, max: 1 }
                      : { kind },
              );
            }}
          >
            <option value="map">One map</option>
            <option value="set">A list of maps</option>
            {!noTiers && <option value="tiers">A tier range</option>}
            <option value="any">Any map</option>
          </Select>
          {value.kind === "map" &&
            (value.map_id ? (
              <div className="border-border bg-bg flex h-10 items-center justify-between gap-2 rounded-md border pr-1 pl-3 text-sm">
                <span className="truncate">
                  {choices.mapNames.get(value.map_id) ?? `Map ${value.map_id}`}
                </span>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => onChange({ kind: "map", map_id: 0 })}
                >
                  Change
                </Button>
              </div>
            ) : (
              <MapPicker
                label="Search maps"
                pickLabel="Pick"
                onPick={(map) => {
                  choices.onMapPicked(map);
                  onChange({ kind: "map", map_id: map.id });
                }}
              />
            ))}
          {value.kind === "set" && (
            <MapListField
              listId={value.set_id}
              lists={choices.sets}
              badgeName={choices.badgeName}
              onChange={(id) => onChange({ kind: "set", set_id: id })}
            />
          )}
          {value.kind === "tiers" && (
            <div className="flex items-center gap-2">
              <Input
                aria-label="Lowest tier"
                type="number"
                min={1}
                value={value.min}
                onChange={(event) =>
                  onChange({ ...value, min: whole(event.target.value, 0) })
                }
              />
              <span className="text-text-muted text-sm">to</span>
              <Input
                aria-label="Highest tier"
                type="number"
                min={1}
                value={value.max}
                onChange={(event) =>
                  onChange({ ...value, max: whole(event.target.value, 0) })
                }
              />
            </div>
          )}
        </div>
      )}
    </Field>
  );
}

function TrackField({
  value,
  onChange,
}: {
  value: Track;
  onChange: (value: Track) => void;
}) {
  return (
    <Field label="Track">
      {(id) => (
        <div className="flex flex-col gap-2">
          <Select
            id={id}
            value={value.kind}
            onChange={(event) => {
              const kind = event.target.value as Track["kind"];
              onChange(kind === "bonus" ? { kind, n: 1 } : { kind });
            }}
          >
            <option value="main">Main</option>
            <option value="bonus">One bonus</option>
            <option value="any_bonus">Any bonus</option>
            <option value="any">Main or any bonus</option>
          </Select>
          {value.kind === "bonus" && (
            <Input
              aria-label="Bonus number"
              type="number"
              min={1}
              value={value.n}
              onChange={(event) =>
                onChange({ kind: "bonus", n: whole(event.target.value, 0) })
              }
            />
          )}
        </div>
      )}
    </Field>
  );
}

function StyleField({
  value,
  styles,
  onChange,
}: {
  value: Style;
  styles: Schemas["RankedStyle"][];
  onChange: (value: Style) => void;
}) {
  return (
    <Field label="Style">
      {(id) => (
        <div className="flex flex-col gap-2">
          <Select
            id={id}
            value={value.kind}
            onChange={(event) => {
              const kind = event.target.value as Style["kind"];
              onChange(
                kind === "is"
                  ? { kind, style: styles[0]?.key ?? "" }
                  : { kind },
              );
            }}
          >
            <option value="any">Any styles, mixed</option>
            <option value="is">One named style</option>
            <option value="same">Any one style for all of it</option>
            <option value="every_ranked">Every ranked style</option>
          </Select>
          {value.kind === "is" && (
            <Select
              aria-label="Which style"
              value={value.style}
              onChange={(event) =>
                onChange({ kind: "is", style: event.target.value })
              }
            >
              {styles.map((style) => (
                <option key={style.key} value={style.key}>
                  {style.name}
                </option>
              ))}
            </Select>
          )}
        </div>
      )}
    </Field>
  );
}

function GoalField({
  value,
  onChange,
}: {
  value: Goal;
  onChange: (value: Goal) => void;
}) {
  const under = value.under_ms ?? null;
  return (
    <Field label="Goal">
      {(id) => (
        <div className="flex flex-col gap-2">
          <Select
            id={id}
            value={value.kind}
            onChange={(event) => {
              const kind = event.target.value as Goal["kind"];
              onChange(
                kind === "at_least"
                  ? { kind, n: 10, under_ms: under }
                  : kind === "total"
                    ? { kind, under_ms: under ?? 180_000 }
                    : { kind, under_ms: under },
              );
            }}
          >
            <option value="one">Finish one of them</option>
            <option value="all">Finish all of them</option>
            <option value="at_least">Finish at least N</option>
            <option value="total">All of them, total under</option>
          </Select>
          <div className="flex items-center gap-2">
            {value.kind === "at_least" && (
              <Input
                aria-label="How many maps"
                type="number"
                min={1}
                value={value.n}
                onChange={(event) =>
                  onChange({ ...value, n: whole(event.target.value, 0) })
                }
                className="w-24"
              />
            )}
            <TimeInput
              total={value.kind === "total"}
              value={under}
              onChange={(ms) =>
                onChange(
                  value.kind === "total"
                    ? { ...value, under_ms: ms ?? 0 }
                    : { ...value, under_ms: ms },
                )
              }
            />
          </div>
        </div>
      )}
    </Field>
  );
}

/** "0:40", "40", "1:02.5" as milliseconds; null when empty, NaN for anything else. */
export function parseLimit(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const match = /^(?:(\d+):)?(\d{1,2})(?:\.(\d{1,3}))?$/.exec(trimmed);
  if (!match) return Number.NaN;
  const [, m = "0", s = "0", f = ""] = match;
  return (Number(m) * 60 + Number(s)) * 1000 + Number(f.padEnd(3, "0"));
}

/** "0:40", "3:00", "1:02.500", as the requirements text writes a limit. */
export function formatLimit(ms: number): string {
  const fraction = ms % 1000;
  const seconds = Math.floor(ms / 1000);
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return fraction ? `${clock}.${String(fraction).padStart(3, "0")}` : clock;
}

function TimeInput({
  value,
  total,
  onChange,
}: {
  value: number | null;
  total: boolean;
  onChange: (ms: number | null) => void;
}) {
  return (
    <Input
      aria-label={total ? "Total time limit" : "Time limit"}
      defaultValue={value == null ? "" : formatLimit(value)}
      placeholder={total ? "Total under, m:ss" : "Under m:ss (optional)"}
      className="grow"
      onChange={(event) => {
        const ms = parseLimit(event.target.value);
        if (!Number.isNaN(ms)) onChange(ms);
      }}
    />
  );
}

function RecordGoal({
  rule,
  onChange,
}: {
  rule: RecordRule;
  onChange: (rule: Rule) => void;
}) {
  return (
    <Field label="Records">
      {(id) => (
        <div className="flex items-center gap-2">
          <Input
            id={id}
            aria-label="How many boards"
            type="number"
            min={1}
            value={rule.count}
            onChange={(event) =>
              onChange({ ...rule, count: whole(event.target.value, 0) })
            }
            className="w-20"
          />
          <Select
            aria-label="Set or held"
            value={rule.when}
            className="grow"
            onChange={(event) =>
              onChange({
                ...rule,
                when: event.target.value as RecordRule["when"],
              })
            }
          >
            <option value="set">Ever set</option>
            <option value="held_at_once">Held at the same time</option>
          </Select>
        </div>
      )}
    </Field>
  );
}
