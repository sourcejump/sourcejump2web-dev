// Getting started, with standalone first-run steps and expandable reference topics.
import { ChevronDown, Play, Server } from "lucide-react";
import { ButtonLink } from "@/ui/Button";
import { BeginnerCourseImage } from "./BeginnerCourseImage";
import { DiscordInviteCard } from "./DiscordInviteCard";
import { HelpNavigation } from "./HelpNavigation";
import { helpTopics } from "./helpTopics";

const beginnerPlaylist =
  "https://www.youtube.com/playlist?list=PLRpPuTzNftfjj4cIeyQ8JkSn855XZN56R";

const beginnerPoster = "https://i.ytimg.com/vi/_0g4yq3eEUo";

const bodyStyles =
  "text-text-muted grid gap-3 leading-relaxed [&_a]:text-accent [&_a]:underline-offset-4 [&_a:hover]:underline [&_strong]:text-text [&_code]:break-all [&_code]:rounded-sm [&_code]:bg-surface-raised [&_code]:px-1 [&_code]:text-sm [&_code]:text-accent-hover";

const reference = [
  helpTopics["what-is-bhop"],
  helpTopics["gaining-speed"],
  helpTopics.styles,
  helpTopics.words,
  helpTopics["what-is-sourcejump"],
  helpTopics.commands,
  helpTopics["connecting-a-server"],
];

export function HelpGuide() {
  return (
    <>
      <section aria-labelledby="help-title" className="beginner-hero help-hero">
        <BeginnerCourseImage />
        <div className="beginner-hero-copy help-hero-copy">
          <h1 id="help-title" className="beginner-hero-title">
            Getting <span>started</span>
          </h1>
          <p className="text-text max-w-sm">
            A guide for new players: what bunnyhopping is, what SourceJump is,
            and how to start bhopping.
          </p>
          <ButtonLink
            href="/servers"
            size="sm"
            className="focus-visible:outline-text mt-2 self-start"
          >
            <Server aria-hidden />
            Find a server
          </ButtonLink>
        </div>
      </section>

      <HelpNavigation current="guide" />

      <a
        href={beginnerPlaylist}
        target="_blank"
        rel="noreferrer"
        className="help-video border-border-strong hover:border-text-subtle gap-3 rounded-xl border p-3 transition-colors focus-visible:-outline-offset-2 sm:gap-x-5 sm:p-4"
        aria-labelledby="bhop-video-title bhop-video-action"
        aria-describedby="bhop-video-description"
      >
        {/* The beginner playlist's own cover, served in multiple sizes by YouTube. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`${beginnerPoster}/mqdefault.jpg`}
          srcSet={`${beginnerPoster}/mqdefault.jpg 320w, ${beginnerPoster}/maxresdefault.jpg 1280w`}
          sizes="(min-width: 672px) 256px, 144px"
          alt=""
          decoding="async"
          className="help-video-poster bg-bg aspect-video w-full self-center rounded-md object-contain"
        />
        <span className="help-video-title grid gap-1 self-center">
          <span
            id="bhop-video-title"
            className="font-display text-lg font-bold sm:text-xl"
          >
            Watch the bhop video guide
          </span>
          <span className="text-text font-semibold">
            Linguistie&apos;s beginner series on auto-bhop
          </span>
        </span>
        <span
          id="bhop-video-action"
          className="help-video-action inline-flex min-h-11 items-center justify-center gap-2 justify-self-start rounded-md px-3 text-sm font-bold transition-colors sm:px-4"
        >
          <Play aria-hidden className="size-4 shrink-0 fill-current" />
          Open YouTube playlist
        </span>
        <span
          id="bhop-video-description"
          className="help-video-description text-text-muted"
        >
          The basics step by step, on YouTube. Made for CS:GO, but the movement
          is the same in CS:S.
        </span>
      </a>

      <div className="@4xl:grid-cols-main-aside grid items-start gap-6">
        <GuidePanel topic={helpTopics["first-hops"]} />
        <GuidePanel topic={helpTopics.playing} />
      </div>

      <section aria-labelledby="help-reference-title" className="grid gap-3">
        <h2
          id="help-reference-title"
          className="font-display text-xl font-bold"
        >
          Bhop reference
        </h2>
        <div className="grid gap-2">
          {reference.map(({ id, title, body, icon: Icon }) => (
            <details
              key={id}
              className="group border-border bg-surface open:border-border-strong rounded-lg border"
            >
              <summary className="hover:bg-surface-raised group-open:bg-surface-raised flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-lg px-4 py-2 font-bold focus-visible:-outline-offset-2 sm:px-5 [&::-webkit-details-marker]:hidden">
                <Icon
                  aria-hidden
                  className="text-accent-hover size-4 shrink-0"
                />
                <span className="flex-1">{title}</span>
                <ChevronDown
                  aria-hidden
                  className="text-text-muted size-4 shrink-0 group-open:rotate-180"
                />
              </summary>
              <div
                id={id}
                className={`border-border scroll-mt-20 border-t p-4 sm:p-5 ${bodyStyles}`}
              >
                {body}
              </div>
            </details>
          ))}
        </div>
      </section>

      <DiscordInviteCard />
    </>
  );
}

function GuidePanel({
  topic: { id, title, body, icon: Icon },
}: {
  topic: (typeof helpTopics)[keyof typeof helpTopics];
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="border-border bg-surface grid min-w-0 scroll-mt-20 gap-3 rounded-xl border p-4 sm:p-5"
    >
      <h2
        id={`${id}-title`}
        className="font-display flex items-center gap-3 text-xl font-bold"
      >
        <Icon aria-hidden className="text-accent-hover size-5 shrink-0" />
        {title}
      </h2>
      <div className={bodyStyles}>{body}</div>
    </section>
  );
}
