// The design system's live reference (development only): every token and primitive on one page, for
// contributors building on the site, for review and for the screenshot tests.
import {
  ArrowUpRight,
  ChartNoAxesCombined,
  CircleHelp,
  Globe,
  Map,
  MousePointer2,
  Palette,
  PanelTop,
  PanelsTopLeft,
  Timer,
  Users,
  Zap,
} from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { LegacyBadge } from "@/features/legacy/LegacyBadge";
import { LogEntry } from "@/features/staff/LogEntry";
import { Avatar } from "@/ui/Avatar";
import { Badge } from "@/ui/Badge";
import { Button, ButtonLink } from "@/ui/Button";
import { Card, Label } from "@/ui/Card";
import { DividedList, DividedSection } from "@/ui/Divided";
import { Flag } from "@/ui/Flag";
import { Input } from "@/ui/Input";
import { Select } from "@/ui/Select";
import { Link } from "@/ui/Link";
import { LinkTabs } from "@/ui/LinkTabs";
import { Medal } from "@/ui/Medal";
import { Menu, MenuItem, MenuSeparator } from "@/ui/Menu";
import { Page } from "@/ui/Page";
import { Pager } from "@/ui/Pager";
import { Prose } from "@/ui/Prose";
import { StatCard } from "@/ui/StatCard";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/ui/Table";
import { Tabs } from "@/ui/Tabs";
import { Textarea } from "@/ui/Textarea";
import { TierBadge } from "@/ui/TierBadge";
import { Tooltip } from "@/ui/Tooltip";
import { DialogDemo } from "./DialogDemo";
import { LineChartDemo } from "./LineChartDemo";
import { MotionDemo } from "./MotionDemo";
import { ChoiceMenuDemo } from "./ChoiceMenuDemo";
import { SegmentedDemo } from "./SegmentedDemo";
import { StepChartDemo } from "./StepChartDemo";

export const metadata: Metadata = {
  title: "Style guide",
  robots: { index: false },
};

// Class names are spelled out in full so Tailwind can find them in the source.
const colors = [
  ["bg", "bg-bg"],
  ["surface", "bg-surface"],
  ["surface-raised", "bg-surface-raised"],
  ["surface-overlay", "bg-surface-overlay"],
  ["border", "bg-border"],
  ["border-strong", "bg-border-strong"],
  ["text", "bg-text"],
  ["text-muted", "bg-text-muted"],
  ["text-subtle", "bg-text-subtle"],
  ["accent", "bg-accent"],
  ["accent-hover", "bg-accent-hover"],
  ["accent-soft", "bg-accent-soft"],
  ["success", "bg-success"],
  ["warning", "bg-warning"],
  ["danger", "bg-danger"],
  ["gold", "bg-gold"],
  ["silver", "bg-silver"],
  ["bronze", "bg-bronze"],
  ["tier-1", "bg-tier-1"],
  ["tier-2", "bg-tier-2"],
  ["tier-3", "bg-tier-3"],
  ["tier-4", "bg-tier-4"],
  ["series-1", "bg-series-1"],
  ["series-2", "bg-series-2"],
  ["series-3", "bg-series-3"],
  ["series-4", "bg-series-4"],
  ["series-5", "bg-series-5"],
  ["series-6", "bg-series-6"],
  ["series-7", "bg-series-7"],
  ["series-8", "bg-series-8"],
  ["series-other", "bg-series-other"],
] as const;

const typeScale = [
  ["4xl", "text-4xl font-bold"],
  ["3xl", "text-3xl font-bold"],
  ["2xl", "text-2xl font-bold"],
  ["xl", "text-xl font-bold"],
  ["lg", "text-lg"],
  ["base", "text-base"],
  ["sm", "text-sm"],
  ["xs", "text-xs"],
] as const;

// Sample data: invented players on real map names.
const leaderboard = [
  {
    name: "nova",
    time: "01:24.405",
    style: "Normal",
    diff: "WR",
    date: "Oct 12",
  },
  {
    name: "ricochet",
    time: "01:24.645",
    style: "Normal",
    diff: "+0.240",
    date: "Oct 9",
  },
  {
    name: "strafe_cat",
    time: "01:25.125",
    style: "Normal",
    diff: "+0.720",
    date: "Sep 30",
  },
  {
    name: "lowgrav",
    time: "01:26.010",
    style: "Normal",
    diff: "+1.605",
    date: "Sep 28",
  },
  {
    name: "Ørjan",
    time: "01:31.977",
    style: "Normal",
    diff: "+7.572",
    date: "Aug 2",
  },
];

const colorGroups = [
  ["Surfaces and borders", colors.slice(0, 6)],
  ["Text and accent", colors.slice(6, 12)],
  ["States and placements", colors.slice(12, 18)],
  ["Tiers", colors.slice(18, 22)],
  ["Chart series", colors.slice(22)],
] as const;

const guide = {
  previews: { title: "Page previews", icon: PanelsTopLeft },
  foundations: { title: "Foundations", icon: Palette },
  controls: { title: "Controls", icon: MousePointer2 },
  navigation: { title: "Navigation", icon: PanelTop },
  data: { title: "Data display", icon: ChartNoAxesCombined },
  overlays: { title: "Overlays", icon: CircleHelp },
  motion: { title: "Motion", icon: Zap },
} as const;

const previews = [
  {
    title: "Public pages",
    links: [
      ["Home and server card hover", "/"],
      ["Server browser and peak player chart", "/servers?preview=mock"],
      ["Community feed and posts", "/community?preview=mock"],
      ["Ruleset", "/ruleset"],
    ],
  },
  {
    title: "Error screens",
    links: [
      ["Sign-in failure", "/sign-in/failed"],
      ["Page not found", "/preview-not-found"],
      ["Generic error", "/dev/error-preview"],
    ],
  },
] as const;

export default async function StyleGuidePage({
  searchParams,
}: PageProps<"/dev/ui">) {
  if (process.env.NODE_ENV !== "development") notFound();
  const query = await searchParams;
  const style = query.style === "1" ? 1 : query.style === "2" ? 2 : 0;
  const requested = typeof query.page === "string" ? Number(query.page) : 2;
  const page =
    Number.isInteger(requested) && requested >= 1 && requested <= 5
      ? requested
      : 2;
  const pagerHref = (target: number) =>
    `/dev/ui?page=${target}${style ? `&style=${style}` : ""}#pagination`;

  return (
    <Page className="gap-5 py-6">
      <header className="border-border border-b pb-5">
        <h1 className="font-display text-3xl font-bold">
          SourceJump style guide
        </h1>
        <p className="text-text-muted mt-2 text-sm">
          Design tokens and interactive examples from{" "}
          <code className="text-text font-mono">src/ui/</code>.
        </p>
      </header>
      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-5">
        <nav
          aria-label="Style guide sections"
          className="border-border bg-surface rounded-xl border p-2 lg:sticky lg:top-5"
        >
          <ul className="flex flex-wrap gap-1 lg:flex-col">
            {Object.entries(guide).map(([id, { title, icon: Icon }]) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  className="text-text-muted hover:bg-accent-soft hover:text-accent flex items-center gap-2 rounded-md px-2.5 py-2 text-sm transition-colors duration-(--duration-fast)"
                >
                  <Icon aria-hidden className="text-accent size-4 shrink-0" />
                  {title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="@container flex min-w-0 flex-col gap-8 lg:col-span-4">
          <GuideGroup id="previews">
            <div className="grid min-w-0 gap-3 @xl:grid-cols-3">
              {previews.map(({ title, links }) => (
                <div
                  key={title}
                  className="border-border bg-surface min-w-0 rounded-xl border"
                >
                  <h3 className="border-border border-b px-4 py-3 text-sm font-bold">
                    {title}
                  </h3>
                  <ul className="divide-border divide-y px-4">
                    {links.map(([label, href]) => (
                      <li key={href}>
                        <Link
                          href={href}
                          className="text-text-muted hover:text-accent flex items-center justify-between gap-2 py-2.5 text-sm transition-colors duration-(--duration-fast)"
                        >
                          {label}
                          <ArrowUpRight
                            aria-hidden
                            className="size-3 shrink-0"
                          />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </GuideGroup>

          <GuideGroup id="foundations">
            <Section title="Colors">
              <div className="grid gap-4 sm:grid-cols-2">
                {colorGroups.map(([name, swatches]) => (
                  <div
                    key={name}
                    className={`border-border bg-bg flex min-w-0 flex-col gap-3 rounded-lg border p-3 ${name === "Chart series" ? "sm:col-span-2" : ""}`}
                  >
                    <h4 className="text-sm font-semibold">{name}</h4>
                    <ul
                      className={`grid grid-cols-2 gap-2 ${name === "Chart series" ? "sm:grid-cols-5" : "sm:grid-cols-3"}`}
                    >
                      {swatches.map(([token, className]) => (
                        <li key={token} className="min-w-0">
                          <div
                            className={`border-border h-8 rounded-md border ${className}`}
                          />
                          <code className="text-text-muted text-2xs mt-1 block font-mono wrap-anywhere">
                            {token}
                          </code>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </Section>
            <Section title="Type">
              <p className="text-text-muted text-sm">
                Manrope for headings and body, Geist Mono for code, and Play for
                the wordmark.
              </p>
              <div className="flex flex-col gap-2">
                {typeScale.map(([name, className]) => (
                  <div
                    key={name}
                    className="flex flex-col items-start sm:flex-row sm:items-baseline sm:gap-6"
                  >
                    <code className="text-text-subtle w-12 shrink-0 text-xs">
                      {name}
                    </code>
                    <span className={className}>01:24.405</span>
                  </div>
                ))}
              </div>
            </Section>
            <Section title="Radius and elevation">
              <div className="flex flex-wrap gap-4">
                <Swatch label="radius-sm · badges" className="rounded-sm" />
                <Swatch
                  label="radius-md · controls, rows"
                  className="rounded-md"
                />
                <Swatch
                  label="radius-lg · cards, dialogs"
                  className="rounded-lg"
                />
                <Swatch
                  label="shadow-popover"
                  className="shadow-popover rounded-md"
                />
                <Swatch
                  label="shadow-dialog"
                  className="shadow-dialog rounded-lg"
                />
                <Swatch
                  label="shadow-glow"
                  className="shadow-glow rounded-md"
                />
              </div>
            </Section>
            <Section title="Prose">
              <Card>
                {/* Fixed sample HTML, as the API renders a post's Markdown. */}
                <Prose
                  html={`<h2>A heading</h2><p>Paragraphs with <em>emphasis</em>, <strong>bold</strong>, <del>struck</del> text, <code>code</code> and <a href="/maps">a link</a>.</p><blockquote><p>A quote.</p></blockquote><ul><li>A list</li><li>With two items</li></ul>`}
                />
              </Card>
            </Section>
          </GuideGroup>
          <GuideGroup id="controls">
            <Section title="Buttons">
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary">View records</Button>
                <Button>Browse maps</Button>
                <Button variant="soft">Lift ban</Button>
                <Button variant="ghost">Cancel</Button>
                <Button variant="primary" size="sm">
                  Small primary
                </Button>
                <Button size="xs">Extra small</Button>
                <Button size="sm">
                  <Timer aria-hidden />
                  With icon
                </Button>
                <ButtonLink href="/ruleset" variant="ghost" size="sm">
                  Link styled as a button
                </ButtonLink>
                <Button disabled>Disabled</Button>
              </div>
            </Section>
            <Section title="Inputs and avatars">
              <div className="grid items-start gap-5 sm:grid-cols-2">
                <div className="flex flex-col gap-3">
                  <Input placeholder="bhop_forest" aria-label="Map name" />
                  <Select aria-label="Country">
                    <option value="">Choose a country</option>
                    <option value="au">Australia</option>
                    <option value="de">Germany</option>
                    <option value="us">United States</option>
                  </Select>
                  <Textarea
                    placeholder="A post's text, in Markdown"
                    aria-label="Post text"
                    rows={3}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Avatar name="nova" size="sm" />
                  <Avatar name="ricochet" size="md" />
                  <Avatar name="strafe cat" size="lg" />
                  <Avatar name="Ørjan" size="xl" />
                </div>
              </div>
            </Section>
          </GuideGroup>
          <GuideGroup id="navigation">
            <Section title="Tabs">
              <div className="grid gap-8 lg:grid-cols-2">
                <Tabs
                  label="Styles"
                  tabs={[
                    {
                      id: "normal",
                      label: "Normal",
                      content: <Panel>Normal records</Panel>,
                    },
                    {
                      id: "sideways",
                      label: "Sideways",
                      content: <Panel>Sideways records</Panel>,
                    },
                    {
                      id: "w-only",
                      label: "W-only",
                      content: <Panel>W-only records</Panel>,
                    },
                  ]}
                />
                <Tabs
                  label="Sort maps"
                  variant="segmented"
                  tabs={[
                    {
                      id: "tier",
                      label: "Tier",
                      content: <Panel>Sorted by tier</Panel>,
                    },
                    {
                      id: "popular",
                      label: "Popular",
                      content: <Panel>Sorted by completions</Panel>,
                    },
                    {
                      id: "newest",
                      label: "Newest",
                      content: <Panel>Sorted by date added</Panel>,
                    },
                  ]}
                />
              </div>
              <p className="text-text-muted text-sm">
                LinkTabs look the same but are links, for views the server
                renders, such as the Maps page&apos;s sort:
              </p>
              <LinkTabs
                label="Example styles"
                className="self-start"
                tabs={["Normal", "Sideways", "W-only"].map((name, index) => ({
                  href:
                    index === 0
                      ? "/dev/ui#navigation"
                      : `/dev/ui?style=${index}#navigation`,
                  label: name,
                  current: index === style,
                }))}
              />
              <p className="text-text-muted text-sm">
                Segmented looks the same and changes the view in place, like a
                server&apos;s activity range:
              </p>
              <SegmentedDemo />
              <p className="text-text-muted text-sm">
                ChoiceMenu picks one option from a list, like a board&apos;s
                style and track:
              </p>
              <ChoiceMenuDemo />
            </Section>
            <Section title="Pagination" id="pagination">
              <Pager page={page} pageCount={5} href={pagerHref} />
            </Section>
          </GuideGroup>
          <GuideGroup id="data">
            <Section title="Badges, flags, medals and tiers">
              <div className="flex flex-wrap items-center gap-3">
                <Badge tone="accent">WR</Badge>
                <Badge>Normal</Badge>
                <Badge tone="success">Online</Badge>
                <Badge tone="warning">Outdated plugin</Badge>
                <Badge tone="danger">Key revoked</Badge>
                <LegacyBadge />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {["NO", "US", "DE", "BR", "KR", null].map((code) => (
                  <Flag key={code ?? "none"} code={code} />
                ))}
                <span className="text-text-muted text-sm">
                  The last is the placeholder for no country on Steam.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {[1, 2, 3, 4, 12].map((placement) => (
                  <Medal key={placement} placement={placement} />
                ))}
              </div>
              <div className="flex flex-col gap-2">
                <p className="text-text-muted text-sm">
                  Tier colors follow each tier&apos;s position on the ramp, so
                  they work for any tier count staff set. Shown with 10 and with
                  6:
                </p>
                {[10, 6].map((count) => (
                  <div key={count} className="flex flex-wrap gap-2">
                    {Array.from({ length: count }, (_, index) => (
                      <TierBadge
                        key={index}
                        tier={index + 1}
                        tierCount={count}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </Section>
            <Section title="Stat cards">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                  label="World records"
                  value={24892}
                  icon={Globe}
                  detail="12 today"
                />
                <StatCard label="Active players" value={8412} icon={Users} />
                <StatCard label="Maps" value={3105} icon={Map} />
                <StatCard
                  label="Completed runs"
                  value={14_800_000}
                  format={{ notation: "compact", maximumFractionDigits: 1 }}
                  icon={Timer}
                />
              </div>
            </Section>
            <Section title="Table">
              <Table>
                <TableHead>
                  <tr>
                    <TableHeaderCell className="w-16">Rank</TableHeaderCell>
                    <TableHeaderCell>Player</TableHeaderCell>
                    <TableHeaderCell>Map</TableHeaderCell>
                    <TableHeaderCell numeric>Time</TableHeaderCell>
                    <TableHeaderCell>Style</TableHeaderCell>
                    <TableHeaderCell numeric>Diff</TableHeaderCell>
                    <TableHeaderCell numeric>Date</TableHeaderCell>
                  </tr>
                </TableHead>
                <TableBody>
                  {leaderboard.map((run, index) => (
                    <TableRow key={run.name} highlight={index === 0}>
                      <TableCell>
                        <Medal placement={index + 1} />
                      </TableCell>
                      <TableCell>
                        <span className="flex items-center gap-2">
                          <Avatar name={run.name} size="sm" />
                          {run.name}
                        </span>
                      </TableCell>
                      <TableCell className="text-text-muted">
                        bhop_forest
                      </TableCell>
                      <TableCell numeric>{run.time}</TableCell>
                      <TableCell className="text-text-muted">
                        {run.style}
                      </TableCell>
                      <TableCell numeric>
                        {run.diff === "WR" ? (
                          <Badge tone="accent">WR</Badge>
                        ) : (
                          <span className="text-text-muted">{run.diff}</span>
                        )}
                      </TableCell>
                      <TableCell numeric className="text-text-muted">
                        {run.date}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Section>
            <Section title="Step chart">
              <Card>
                <StepChartDemo />
              </Card>
            </Section>
            <Section title="Server activity line chart">
              <Card>
                <LineChartDemo />
              </Card>
            </Section>
            <Section title="Staff activity">
              <Card className="flex flex-col gap-3 py-2">
                <DividedList>
                  <LogEntry
                    audit
                    entry={{
                      id: 1,
                      at: "2026-10-12T21:04:00Z",
                      actor: { name: "Kite", steamid64: "76561199900000001" },
                      action: "publish_zones",
                      target: "bhop_badges",
                      reason: "Adjusted the main track finish.",
                      detail: {},
                    }}
                  />
                  <LogEntry
                    audit
                    entry={{
                      id: 2,
                      at: "2026-10-12T20:44:00Z",
                      action: "list_server",
                      target: "203.0.113.9:27015",
                      detail: {},
                    }}
                  />
                </DividedList>
                <DividedSection className="flex justify-end pb-2">
                  <Button size="sm" variant="ghost">
                    Action
                  </Button>
                </DividedSection>
              </Card>
            </Section>
          </GuideGroup>
          <GuideGroup id="overlays">
            <Section title="Menus, dialogs and tooltips">
              <div className="flex flex-wrap items-center gap-3">
                <Tooltip content="12 October 2026, 21:04 UTC">
                  <Button variant="ghost">Hover or focus me</Button>
                </Tooltip>
                <Menu trigger="Account">
                  <MenuItem>Profile</MenuItem>
                  <MenuItem>Settings</MenuItem>
                  <MenuSeparator />
                  <MenuItem>Sign out</MenuItem>
                </Menu>
                <DialogDemo />
              </div>
            </Section>
          </GuideGroup>
          <GuideGroup id="motion">
            <Section title="Transitions and entrances">
              <p className="text-text-muted text-sm">
                With reduced motion turned on, each one shows its end state at
                once.
              </p>
              <MotionDemo />
            </Section>
          </GuideGroup>
        </div>
      </div>
    </Page>
  );
}

function GuideGroup({
  id,
  children,
}: {
  id: keyof typeof guide;
  children: ReactNode;
}) {
  const { title, icon: Icon } = guide[id];
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="flex min-w-0 scroll-mt-6 flex-col gap-3"
    >
      <h2
        id={`${id}-title`}
        className="font-display flex items-center gap-2 text-xl font-bold"
      >
        <Icon aria-hidden className="text-accent size-5" /> {title}
      </h2>
      {children}
    </section>
  );
}

function Section({
  title,
  id,
  children,
}: {
  title: string;
  id?: string;
  children: ReactNode;
}) {
  return (
    <div
      id={id}
      className="border-border bg-surface flex min-w-0 scroll-mt-6 flex-col gap-4 rounded-xl border p-4"
    >
      <h3 className="border-border border-b pb-2 text-sm font-bold">{title}</h3>
      {children}
    </div>
  );
}

function Swatch({ label, className }: { label: string; className: string }) {
  return (
    <div className="flex flex-col gap-2">
      <div
        className={`border-border-strong bg-surface size-24 border ${className}`}
      />
      <Label>{label}</Label>
    </div>
  );
}

function Panel({ children }: { children: ReactNode }) {
  return <Card className="text-text-muted text-sm">{children}</Card>;
}
