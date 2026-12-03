import { ArrowRight } from "lucide-react";
import { Link } from "@/ui/Link";

const courseImage =
  "https://files.sourcejump.net/maps/bhop_overthinker/38c7ebea4f2e";

export function HomeBeginnerGuide() {
  return (
    <section aria-labelledby="home-beginner-title" className="beginner-hero">
      {/* SourceJump's map gallery serves this screenshot in two sizes. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`${courseImage}-1920.webp`}
        srcSet={`${courseImage}-480.webp 480w, ${courseImage}-1920.webp 1920w`}
        alt=""
        fetchPriority="high"
        decoding="async"
        sizes="(min-width: 1536px) 1280px, (min-width: 1024px) 82vw, 100vw"
        className="beginner-hero-image"
      />
      <div className="beginner-hero-copy">
        <h2 id="home-beginner-title" className="beginner-hero-title">
          New to <span>bhop?</span>
        </h2>
        <Link
          href="/help"
          className="group bg-text text-bg hover:bg-accent-hover focus-visible:outline-text inline-flex w-fit items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-bold transition-colors duration-(--duration-fast)"
        >
          Read the beginner guide
          <ArrowRight
            aria-hidden
            className="size-4 transition-transform duration-(--duration-fast) motion-safe:group-hover:translate-x-0.5"
          />
        </Link>
      </div>
    </section>
  );
}
