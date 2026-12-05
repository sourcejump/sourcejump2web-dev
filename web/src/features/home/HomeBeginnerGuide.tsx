import { ArrowRight } from "lucide-react";
import { BeginnerCourseImage } from "@/features/help/BeginnerCourseImage";
import { classNames } from "@/ui/classNames";
import { accentButtonHover } from "@/ui/controlStyles";
import { Link } from "@/ui/Link";

export function HomeBeginnerGuide() {
  return (
    <section aria-labelledby="home-beginner-title" className="beginner-hero">
      <BeginnerCourseImage />
      <div className="beginner-hero-copy">
        <h2 id="home-beginner-title" className="beginner-hero-title">
          New to <span>bhop?</span>
        </h2>
        <Link
          href="/help"
          className={classNames(
            "group bg-text text-bg focus-visible:outline-text inline-flex w-fit items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-bold transition-colors duration-(--duration-fast)",
            accentButtonHover,
          )}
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
