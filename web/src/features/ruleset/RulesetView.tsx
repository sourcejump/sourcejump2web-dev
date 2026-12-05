// The current ruleset, as `GET /v1/ruleset` serves it.
import type { ReactNode } from "react";
import {
  Ban,
  ListChecks,
  MapPin,
  Settings2,
  ShieldCheck,
  ToggleRight,
} from "lucide-react";
import type { Schemas } from "@/api/client";
import { classNames } from "@/ui/classNames";
import { currentRuleset } from "./currentRuleset";
import { displayStyleOrder } from "./styleOrder";

const publishedDate = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
});

const sections = {
  "ranked-styles": { title: "Ranked styles", icon: ListChecks },
  "required-cvars": { title: "Required cvars", icon: Settings2 },
  "required-plugins": { title: "Required plugins", icon: ShieldCheck },
  "forbidden-plugins": { title: "Forbidden plugins", icon: Ban },
  zones: { title: "Zones", icon: MapPin },
  features: { title: "Features", icon: ToggleRight },
};

export async function RulesetView() {
  const ruleset = await currentRuleset().catch(() => undefined);

  if (!ruleset) {
    return (
      <p className="border-border bg-surface text-text-muted rounded-xl border p-4">
        {ruleset === null
          ? "No ruleset has been published yet."
          : "The ruleset couldn't be loaded. Try again in a moment."}
      </p>
    );
  }
  return <RulesetDetails ruleset={ruleset} />;
}

function RulesetDetails({ ruleset }: { ruleset: Schemas["Ruleset"] }) {
  const cvars = Object.entries(ruleset.cvars);
  const features = Object.entries(ruleset.features);
  const names = new Map(ruleset.styles.map((style) => [style.key, style.name]));

  return (
    <div className="flex flex-col gap-4">
      <p className="border-border text-text-muted border-b pb-3 text-center text-xs leading-5 tabular-nums">
        <strong className="text-text font-semibold">
          Version {ruleset.version}
        </strong>
        , published{" "}
        <time dateTime={ruleset.published_at}>
          {publishedDate.format(new Date(ruleset.published_at))}
        </time>
        . Plugin {ruleset.plugin.min_version} or newer.
      </p>
      <div className="[&_code]:bg-surface-raised flex min-w-0 flex-col gap-3 [&_code]:rounded-sm [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-xs">
        <Section id="ranked-styles">
          <dl>
            {displayStyleOrder([...names.keys()]).map((key) => (
              <Row key={key} name={names.get(key)} layout="compact">
                <code>{key}</code>
              </Row>
            ))}
          </dl>
        </Section>

        <Section id="required-cvars">
          {cvars.length === 0 ? (
            <None />
          ) : (
            <dl>
              {cvars.map(([name, value]) => (
                <Row key={name} name={<code>{name}</code>}>
                  <code>{value}</code>
                </Row>
              ))}
            </dl>
          )}
        </Section>

        <Section id="required-plugins">
          {ruleset.plugins.required.length === 0 ? (
            <None />
          ) : (
            <dl>
              {ruleset.plugins.required.map((plugin) => (
                <Row key={plugin.name} name={plugin.name}>
                  {plugin.versions.length === 0
                    ? "Any version"
                    : plugin.versions.join(", ")}
                </Row>
              ))}
            </dl>
          )}
        </Section>

        <Section id="forbidden-plugins">
          {ruleset.plugins.forbidden.length === 0 ? (
            <None />
          ) : (
            <dl>
              {ruleset.plugins.forbidden.map((plugin) => (
                <Row
                  key={`${plugin.name}:${plugin.file_hash}`}
                  name={plugin.name ?? "Unnamed"}
                >
                  {plugin.file_hash && <code>{plugin.file_hash}</code>}
                </Row>
              ))}
            </dl>
          )}
        </Section>

        <Section id="zones">
          <dl>
            <Row name="Loaded from" layout="wide-value">
              <code>{ruleset.zones.source_url}</code>
            </Row>
            <Row name="Zone types SourceJump controls" layout="wide-value">
              {ruleset.zones.controlled_types.join(", ")}
            </Row>
          </dl>
        </Section>

        <Section id="features">
          {features.length === 0 ? (
            <None />
          ) : (
            <dl>
              {features.map(([name, enabled]) => (
                <Row key={name} name={<code>{name}</code>}>
                  {enabled ? "On" : "Off"}
                </Row>
              ))}
            </dl>
          )}
        </Section>
      </div>
    </div>
  );
}

function Section({
  id,
  children,
}: {
  id: keyof typeof sections;
  children: ReactNode;
}) {
  const { title, icon: Icon } = sections[id];
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="border-border bg-surface min-w-0 scroll-mt-28 overflow-hidden rounded-xl border lg:scroll-mt-6"
    >
      <h2
        id={`${id}-title`}
        className="font-display border-border flex items-center gap-2 border-b px-4 py-2.5 text-base font-bold"
      >
        <Icon
          aria-hidden
          className={classNames(
            "size-4",
            id === "forbidden-plugins" ? "text-danger" : "text-accent",
          )}
        />
        {title}
      </h2>
      {children}
    </section>
  );
}

/** One rule: its name, and its value beside it (under it on a phone). */
function Row({
  name,
  children,
  layout = "default",
}: {
  name: ReactNode;
  children: ReactNode;
  layout?: "default" | "compact" | "wide-value";
}) {
  const wideValue = layout === "wide-value";
  return (
    <div
      className={classNames(
        "border-border grid border-b px-4 py-2 text-sm leading-5 last:border-b-0",
        layout === "compact"
          ? "grid-cols-2 gap-4"
          : wideValue
            ? "gap-1 sm:flex sm:gap-4"
            : "gap-1 sm:grid-cols-2 sm:gap-4",
      )}
    >
      <dt
        className={classNames(
          "font-semibold wrap-anywhere",
          wideValue && "sm:w-48 sm:shrink-0 md:w-52",
        )}
      >
        {name}
      </dt>
      <dd
        className={classNames(
          "text-text-muted min-w-0 wrap-anywhere empty:hidden",
          wideValue && "sm:flex-1",
        )}
      >
        {children}
      </dd>
    </div>
  );
}

function None() {
  return <p className="text-text-muted px-4 py-3 text-sm">None.</p>;
}
