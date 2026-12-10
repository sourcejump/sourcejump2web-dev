"use client";
// A badge's rule, built from dropdowns: one per part of a finish or record rule (maps, track, style, goal),
// and "all of" / "one of" holding further rules. Each part shows its own reason when `Rule::check` refuses it.
import { Plus, X } from "lucide-react";
import { type ReactNode, useId } from "react";
import { Button } from "@/ui/Button";
import { classNames } from "@/ui/classNames";
import { Input } from "@/ui/Input";
import { Select } from "@/ui/Select";
import {
  check,
  type Goal,
  limit,
  type Maps,
  MAX_DEPTH,
  newFinish,
  newRecord,
  parseLimit,
  type Rule,
  type Style,
  type Track,
} from "./mockRule";
import { mapSets, maps, rankedStyles } from "./mockStaff";

export function RuleEditor({
  rule,
  onChange,
  depth = 1,
  onRemove,
}: {
  rule: Rule;
  onChange: (rule: Rule) => void;
  depth?: number;
  onRemove?: () => void;
}) {
  const nested = depth > 1;
  const ownError = localError(rule, depth);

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
            onChange={(value) => onChange({ ...rule, maps: value })}
          />
          <TrackField
            value={rule.track}
            onChange={(value) => onChange({ ...rule, track: value })}
          />
          <StyleField
            value={rule.style}
            onChange={(value) => onChange({ ...rule, style: value })}
          />
          {rule.kind === "finish" ? (
            <GoalField
              value={rule.goal}
              onChange={(value) => onChange({ ...rule, goal: value })}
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
              depth={depth + 1}
              onChange={(value) =>
                onChange({
                  ...rule,
                  rules: rule.rules.map((r, i) => (i === index ? value : r)),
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
            disabled={rule.rules.length >= 10}
            onClick={() =>
              onChange({ ...rule, rules: [...rule.rules, newFinish()] })
            }
          >
            <Plus aria-hidden />
            Add a part
          </Button>
        </div>
      )}

      {rule.kind === "manual" && (
        <p className="text-text-muted text-sm">
          Nobody earns it by playing. Staff award it to players from their
          profile&rsquo;s Manage view, or to a list of players from this page.
        </p>
      )}

      {ownError && (
        <p className="text-danger motion-enter text-sm" role="status">
          {sentence(ownError)}
        </p>
      )}
    </div>
  );
}

/** The reason that belongs to this part itself, not to one of the parts inside it. */
function localError(rule: Rule, depth: number): string | null {
  if (rule.kind === "all" || rule.kind === "any") {
    return rule.rules.length < 2 || rule.rules.length > 10
      ? check({ ...rule, rules: [] }, depth)
      : null;
  }
  return check(rule, depth);
}

export const sentence = (reason: string) =>
  reason.charAt(0).toUpperCase() + reason.slice(1) + ".";

function changeKind(rule: Rule, kind: Rule["kind"]): Rule {
  if (kind === rule.kind) return rule;
  const parts =
    rule.kind === "finish" || rule.kind === "record"
      ? { maps: rule.maps, style: rule.style, track: rule.track }
      : {};
  switch (kind) {
    case "finish":
      return { ...newFinish(), ...parts } as Rule;
    case "record":
      return { ...newRecord(), ...parts } as Rule;
    case "all":
    case "any":
      return {
        kind,
        rules:
          rule.kind === "all" || rule.kind === "any"
            ? rule.rules
            : rule.kind === "manual"
              ? [newFinish(), newFinish()]
              : [rule, newFinish()],
      };
    case "manual":
      return { kind: "manual" };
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

function MapsField({
  value,
  onChange,
}: {
  value: Maps;
  onChange: (value: Maps) => void;
}) {
  const listId = useId();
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
                  ? { kind, map_id: maps[0]?.id ?? 0 }
                  : kind === "set"
                    ? { kind, set_id: mapSets[0]?.id ?? 0 }
                    : kind === "tiers"
                      ? { kind, min: 1, max: 1 }
                      : { kind },
              );
            }}
          >
            <option value="map">One map</option>
            <option value="set">A map set</option>
            <option value="tiers">A tier range</option>
            <option value="any">Any map</option>
          </Select>
          {value.kind === "map" && (
            <>
              <Input
                aria-label="Map"
                list={listId}
                defaultValue={maps.find((m) => m.id === value.map_id)?.name}
                placeholder="Search maps"
                onChange={(event) => {
                  const map = maps.find((m) => m.name === event.target.value);
                  if (map) onChange({ kind: "map", map_id: map.id });
                }}
              />
              <datalist id={listId}>
                {maps.map((m) => (
                  <option key={m.id} value={m.name} />
                ))}
              </datalist>
            </>
          )}
          {value.kind === "set" && (
            <Select
              aria-label="Map set"
              value={value.set_id}
              onChange={(event) =>
                onChange({ kind: "set", set_id: Number(event.target.value) })
              }
            >
              {mapSets.map((set) => (
                <option key={set.id} value={set.id}>
                  {set.name} ({set.maps.length} maps)
                </option>
              ))}
            </Select>
          )}
          {value.kind === "tiers" && (
            <div className="flex items-center gap-2">
              <Input
                aria-label="Lowest tier"
                type="number"
                min={1}
                value={value.min}
                onChange={(event) =>
                  onChange({ ...value, min: Number(event.target.value) })
                }
              />
              <span className="text-text-muted text-sm">to</span>
              <Input
                aria-label="Highest tier"
                type="number"
                min={1}
                value={value.max}
                onChange={(event) =>
                  onChange({ ...value, max: Number(event.target.value) })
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
                onChange({ kind: "bonus", n: Number(event.target.value) })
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
  onChange,
}: {
  value: Style;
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
                  ? { kind, style: rankedStyles[0]?.key ?? "normal" }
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
              {rankedStyles.map((style) => (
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
  return (
    <Field label="Goal">
      {(id) => (
        <div className="flex flex-col gap-2">
          <Select
            id={id}
            value={value.kind}
            onChange={(event) => {
              const kind = event.target.value as Goal["kind"];
              const under = value.under_ms;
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
                  onChange({ ...value, n: Number(event.target.value) })
                }
                className="w-24"
              />
            )}
            <TimeInput
              required={value.kind === "total"}
              value={value.under_ms}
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

function TimeInput({
  value,
  required,
  onChange,
}: {
  value: number | null;
  required: boolean;
  onChange: (ms: number | null) => void;
}) {
  return (
    <Input
      aria-label={required ? "Total time limit" : "Time limit"}
      defaultValue={value == null ? "" : limit(value)}
      placeholder={required ? "Total under, m:ss" : "Under m:ss (optional)"}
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
  rule: Extract<Rule, { kind: "record" }>;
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
              onChange({ ...rule, count: Number(event.target.value) })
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
                when: event.target.value as "set" | "held_at_once",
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
