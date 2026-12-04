// The course screenshot shared by the homepage and its beginner guide.
const courseImage =
  "https://files.sourcejump.net/maps/bhop_overthinker/38c7ebea4f2e";

export function BeginnerCourseImage() {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`${courseImage}-1920.webp`}
      srcSet={`${courseImage}-480.webp 480w, ${courseImage}-1920.webp 1920w`}
      alt=""
      fetchPriority="high"
      decoding="async"
      sizes="(min-width: 1536px) 1280px, (min-width: 1024px) 82vw, 100vw"
      className="beginner-hero-image"
    />
  );
}
