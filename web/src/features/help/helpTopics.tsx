// The original help copy, grouped into steps, comparisons and definitions.
import {
  BookOpen,
  Footprints,
  Gauge,
  Layers,
  Mouse,
  Plug,
  Server,
  Terminal,
  Trophy,
} from "lucide-react";
import type { ReactNode } from "react";
import { VerifiedServerBadge } from "@/features/servers/VerifiedServerBadge";
import { DISCORD_URL } from "@/features/site/community";
import { Link } from "@/ui/Link";

const factGrid = "grid gap-2 @lg:grid-cols-2";
const fact = "rounded-md border border-border bg-bg p-3 sm:p-4";
const steps = "help-steps grid gap-2";
const step = `help-step ${fact}`;
const comparisonGrid = `${factGrid} @4xl:grid-cols-3`;
const keycap =
  "inline-block min-w-5 rounded-sm border border-border-strong border-b-2 bg-surface-raised px-1 text-center font-mono text-sm text-text";

/** The SourceJump plugin servers install to connect. */
const pluginRepo = "https://github.com/sourcejump/plugins";

/**
 * The commands a new player needs, from the timer every connected server runs (shavit's bhoptimer, with
 * SourceJump's plugin). Each server can also add its own.
 */
const commands: [string, ReactNode][] = [
  ["!r", "Back to the start zone, with a fresh timer."],
  ["!b", "To the bonus start zone, if the map has a bonus."],
  ["!style", "Choose your style."],
  ["!stop", "Stop your timer."],
  [
    "!wr",
    "The map's leaderboard. On a style SourceJump ranks, it shows SourceJump's.",
  ],
  ["!pb", "Your best time on the map."],
  [
    "!replay",
    "Watch the replay bot: the fastest run, played back. A good way to learn a route.",
  ],
  ["!nc", "Noclip: fly through the map to look around. Stops your timer."],
  [
    "!cp",
    "Checkpoints: save a spot and teleport back to it to practise a part. A run that uses them doesn't count.",
  ],
  ["!hide", "Hide other players."],
  ["!hud", "Choose what the on-screen display shows."],
  [
    "!wrdisplay",
    "Choose which styles' SourceJump record announcements you see.",
  ],
  ["!discord", "The link to SourceJump's Discord."],
];

export const helpTopics = {
  "what-is-bhop": {
    id: "what-is-bhop",
    icon: Footprints,
    title: "What bunnyhopping is",
    body: (
      <div className={factGrid}>
        <p className={fact}>
          In Counter-Strike: Source you run at 260 units per second with no
          weapon out, as on most bhop servers. Bunnyhopping, or bhop, is how you
          go faster than that: you keep jumping, and while in the air you
          strafe, which adds speed with every turn.
        </p>
        <p className={fact}>
          Bhop maps are courses built around this: platforms, gaps, ramps and
          turns between a start zone and an end zone. A timer runs from the
          moment you leave the start zone, and the fastest time on each map and
          style is the record.
        </p>
      </div>
    ),
  },
  "what-is-sourcejump": {
    id: "what-is-sourcejump",
    icon: Trophy,
    title: "What SourceJump is",
    body: (
      <div className={factGrid}>
        <p className={fact}>
          SourceJump keeps the global records for CS:S bhop. Servers around the
          world connect to it: they run the same timer, the same rules and the
          SourceJump plugin, and send their players&apos; best times here. So
          each map and style has one leaderboard instead of one per server, and
          a record set on one server counts everywhere.
        </p>
        <p className={fact}>
          Each player has a profile with their times on every map, and new
          records show up in the <Link href="/activity">activity</Link> feed.
          Runs come with a replay you can watch, so you can see how the fastest
          players take each map.
        </p>
        <p className={fact}>
          Any CS:S bhop server can connect.{" "}
          <a href="#connecting-a-server">Connecting a server</a> explains what
          it needs and how to get a key.
        </p>
        <p className={fact}>
          This is SourceJump 2.0, a rebuild of the original site. Times from
          before 2.0 are kept and marked as pre-2.0, but they don&apos;t count
          toward 2.0 records or ranks.
        </p>
        <p className={`${fact} @lg:col-span-2`}>
          The community decides how SourceJump works: the rules, what counts and
          how records are kept are all settled together on the{" "}
          <a href={DISCORD_URL} rel="noreferrer" target="_blank">
            Discord
          </a>
          . The rules in force are on the <Link href="/ruleset">ruleset</Link>{" "}
          page.
        </p>
      </div>
    ),
  },
  "first-hops": {
    id: "first-hops",
    icon: Mouse,
    title: "Your first hops",
    body: (
      <>
        <p>
          Most servers play with auto-bhop: you hold the jump key, and the game
          jumps again on the same tick you land. You don&apos;t need to time
          anything. All of the skill is in the strafing.
        </p>
        <ol role="list" className={steps}>
          <li className={step}>
            <span className="min-w-0">
              Hold <kbd className={keycap}>W</kbd> to get going, jump, and let
              go of <kbd className={keycap}>W</kbd> as soon as you leave the
              ground. <kbd className={keycap}>W</kbd> does nothing for you in
              the air.
            </span>
          </li>
          <li className={step}>
            <span className="min-w-0">Keep holding jump from then on.</span>
          </li>
          <li className={step}>
            <span className="min-w-0">
              Hold <kbd className={keycap}>A</kbd> and move the mouse slowly to
              the left. Before the turn gets sharp, switch: let go of{" "}
              <kbd className={keycap}>A</kbd>, hold{" "}
              <kbd className={keycap}>D</kbd> and move the mouse to the right.
            </span>
          </li>
          <li className={step}>
            <span className="min-w-0">
              Keep switching. The key and the mouse should always point the same
              way, and change together.
            </span>
          </li>
        </ol>
        <p>
          Start with small, smooth movements and an easy map. Jerky or large
          turns lose speed; it&apos;s better to make many gentle strafes than a
          few big ones.
        </p>
      </>
    ),
  },
  "gaining-speed": {
    id: "gaining-speed",
    icon: Gauge,
    title: "How strafing gains speed",
    body: (
      <>
        <p>
          In the air the game only lets your keys push you a little, and only
          sideways from the way you&apos;re already moving. Holding A while
          turning left keeps that push slightly ahead of your direction of
          travel, so each tick of the turn adds a bit of speed. That&apos;s why
          the key and the mouse have to match.
        </p>
        <ul className={factGrid}>
          <li className={fact}>
            <strong className="text-text">Holding W</strong> pushes the way
            you&apos;re already going, which adds nothing in the air and drags
            each strafe off line.
          </li>
          <li className={fact}>
            <strong className="text-text">Turning too fast</strong> for your
            speed loses speed; turning too slowly gains little. The faster you
            go, the smoother the turn has to be.
          </li>
          <li className={fact}>
            <strong className="text-text">Sync</strong> is the share of the time
            your key matched your mouse. Many servers show it after each jump,
            which makes it a good thing to watch while practising.
          </li>
          <li className={fact}>
            <strong className="text-text block">Landing:</strong> with auto-bhop
            you leave the ground the tick you touch it, so friction barely has
            time to slow you. Each tick you stay on the ground brings you closer
            to running speed again.
          </li>
          <li className={`${fact} @lg:col-span-2`}>
            <strong className="text-text">Hitting walls</strong> or the edges of
            platforms costs speed, so the line you take matters as much as the
            strafes.
          </li>
        </ul>
      </>
    ),
  },
  styles: {
    id: "styles",
    icon: Layers,
    title: "Styles",
    body: (
      <>
        <p>
          A style is a variant of the rules with its own leaderboard. The common
          ones:
        </p>
        <ul className={comparisonGrid}>
          <li className={fact}>
            <strong className="text-text block">Normal:</strong> auto-bhop, with
            every key allowed. What most people play.
          </li>
          <li className={fact}>
            <strong className="text-text block">Scroll:</strong> no auto-bhop.
            You press jump yourself as you land, usually with the mouse wheel; a
            late jump costs speed.
          </li>
          <li className={fact}>
            <strong className="text-text block">Sideways:</strong> only W and S,
            strafing while facing sideways.
          </li>
          <li className={fact}>
            <strong className="text-text block">Half-sideways:</strong> W held
            together with A or D, strafing while facing diagonally.
          </li>
          <li className={fact}>
            <strong className="text-text block">W-only:</strong> only W,
            steering with the mouse alone.
          </li>
          <li className={fact}>
            <strong className="text-text block">A/D-only:</strong> only A and D,
            as in the guide above.
          </li>
        </ul>
        <p>
          Which styles count on SourceJump is listed on the{" "}
          <Link href="/ruleset">ruleset</Link> page.
        </p>
      </>
    ),
  },
  playing: {
    id: "playing",
    icon: Server,
    title: "Playing on a server",
    body: (
      <div className="grid gap-2">
        <p className={fact}>
          You need Counter-Strike: Source from Steam. Pick a server with a{" "}
          <VerifiedLabel>verified badge</VerifiedLabel> in the{" "}
          <Link href="/servers">server list</Link>. Only runs on{" "}
          <a href="#connecting-a-server">verified servers</a> count here.
        </p>
        <p className={fact}>
          Every server runs the same timer, so the same{" "}
          <a href="#commands">commands</a> work everywhere.
        </p>
        <p className={fact}>
          When you finish a run faster than your previous best, the server sends
          it to SourceJump. It shows up on the map&apos;s{" "}
          <Link href="/maps">leaderboard</Link>, your profile and{" "}
          <Link href="/activity">activity</Link>.
        </p>
      </div>
    ),
  },
  commands: {
    id: "commands",
    icon: Terminal,
    title: "Commands",
    body: (
      <>
        <p>
          Type these in chat. Most have longer names too, such as{" "}
          <code>!restart</code> for <code>!r</code>. A server can turn some off
          or add its own.
        </p>
        <p className={fact}>
          Use <code>/</code> instead of <code>!</code> to keep the command out
          of chat. For example, type <code>/r</code> to restart quietly.
        </p>
        <dl className={comparisonGrid}>
          {commands.map(([name, what]) => (
            <Term key={name} name={<code>{name}</code>}>
              {what}
            </Term>
          ))}
        </dl>
        <p>
          <Link href="/help/commands">All commands</Link> lists every command on
          a SourceJump server, with its other names and who can use it.
        </p>
      </>
    ),
  },
  words: {
    id: "words",
    icon: BookOpen,
    title: "Words you'll see",
    body: (
      <dl className={comparisonGrid}>
        <Term name="u/s">
          Units per second, the game&apos;s measure of speed. Running is 260.
        </Term>
        <Term name="Strafe">
          One turn in the air with one key held: A while turning left, D while
          turning right.
        </Term>
        <Term name="Sync">
          How much of the time your key matched the direction you were turning.
        </Term>
        <Term name="Gain">How well a strafe turned into speed.</Term>
        <Term name="Style">A rule variant with its own leaderboard.</Term>
        <Term name="Zones">
          The start and end areas of a map; the timer runs between them.
        </Term>
        <Term name="Bonus">
          A separate, usually shorter course on the same map, with its own
          times.
        </Term>
        <Term name="PB, WR">
          <span className="block">Personal best: your fastest time.</span>
          <span className="block">
            World record: The fastest time anyone has set.
          </span>
        </Term>
        <Term name="Tick">
          One step of the game&apos;s simulation. Bhop servers usually run 100
          ticks a second.
        </Term>
      </dl>
    ),
  },
  "connecting-a-server": {
    id: "connecting-a-server",
    icon: Plug,
    title: "Connecting a server",
    body: (
      <>
        <p>
          Any CS:S server can run the{" "}
          <a href={pluginRepo} rel="noreferrer" target="_blank">
            SourceJump plugin
          </a>
          . It comes in one download with shavit&apos;s bhoptimer already set
          up, and gives your server SourceJump&apos;s zones for every map, the
          global records in game (<code>!wrsj</code>) and the standard movement
          fixes. It keeps itself up to date.
        </p>
        <p>
          For your players&apos; times to be sent to SourceJump, the server also
          needs an API key:
        </p>
        <ol role="list" className={steps}>
          <li className={step}>
            <span className="min-w-0">
              Install SourceMod, then extract the plugin&apos;s download into{" "}
              <code>cstrike/</code>.
            </span>
          </li>
          <li className={step}>
            <span className="min-w-0">
              Ask for a key on the{" "}
              <a href={DISCORD_URL} rel="noreferrer" target="_blank">
                Discord
              </a>{" "}
              with your server&apos;s name and address. Staff issue it and add
              the server to the <Link href="/servers">server list</Link>.
            </span>
          </li>
          <li className={step}>
            <span className="min-w-0">
              Put the key in <code>cfg/sourcemod/sourcejump.cfg</code> and
              restart. <code>sm_sj_status</code> in the server console shows
              whether the server is connected.
            </span>
          </li>
        </ol>
        <div className={factGrid}>
          <p className={fact}>
            From then on the server shows as{" "}
            <VerifiedLabel>Verified</VerifiedLabel>, and when a player beats
            their SourceJump personal best on a ranked style, it sends the run
            and its replay.
          </p>
          <p className={fact}>
            The plugin checks the server against the{" "}
            <Link href="/ruleset">ruleset</Link> and sets the required cvars
            itself. Anything else the ruleset requires, such as the BASH
            anti-cheat, is listed there.
          </p>
          <p className={fact}>
            <strong>Keep the key private.</strong> It&apos;s how SourceJump
            knows a time came from your server. If it leaks, ask for a new one:
            the old one stops working.
          </p>
          <p className={fact}>
            <strong>Other styles</strong> are fine: your server can run any
            styles it likes. Only ranked styles are sent; the rest stay on your
            server.
          </p>
        </div>
      </>
    ),
  },
};

function VerifiedLabel({ children }: { children: ReactNode }) {
  return (
    <span className="text-text inline-flex items-center gap-1 align-middle font-semibold">
      <VerifiedServerBadge />
      {children}
    </span>
  );
}

function Term({ name, children }: { name: ReactNode; children: ReactNode }) {
  return (
    <div className={fact}>
      <dt className="text-text mb-1 font-bold">{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}
