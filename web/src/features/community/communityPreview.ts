import "server-only";
import type { Schemas } from "@/api/client";

const posts = [
  {
    id: 900005,
    slug: "bhop-exanimo-in-251",
    kind: "video",
    title: "bhop_exanimo in 2:51 by taegan",
    excerpt:
      "Taegan's run from the SourceJump channel. Watch how the line changes through the tighter sections.",
    video_url: "https://www.youtube.com/watch?v=7tSh6rO88V4",
    body_html:
      "<p>Taegan's run from the SourceJump channel. Watch how the line changes through the tighter sections, especially where the next landing rewards a wider setup.</p>",
  },
  {
    id: 900004,
    slug: "finding-a-faster-line",
    kind: "article",
    title: "Finding a faster line through a familiar map",
    excerpt:
      "Pick one checkpoint, compare two approaches and keep the change that gives you the cleaner exit.",
    body_html: `<p>You don't have to change a whole run to find time. Pick one section where you keep losing speed and compare the path into it with the path out.</p>
<h2>Start with the landing</h2>
<p>Choose where you want to land before worrying about the jump that gets you there. A wider setup can feel slower while giving you a better angle for the next two platforms.</p>
<h2>Compare two attempts</h2>
<ul><li>Run the section at your usual pace and note where you land.</li><li>Try one different approach and watch your speed on the exit.</li><li>Repeat the better line before changing another part of the route.</li></ul>
<p>Browse <a href="/maps">the maps directory</a> to find a route to study.</p>`,
  },
  {
    id: 900003,
    slug: "reading-the-leaderboard",
    kind: "article",
    title: "Reading a map leaderboard",
    excerpt:
      "Choose a style and track, then use runs and splits to see where the quickest routes gain time.",
    body_html:
      '<p>Start with the same style and track as your run so the comparison is meaningful. Open a run from the <a href="/leaderboards">leaderboards</a> to check the route.</p>',
  },
  {
    id: 900002,
    slug: "a-first-session-on-sourcejump",
    kind: "article",
    title: "A first session on SourceJump",
    excerpt:
      "Start on a short map, get comfortable with air strafing and use your first clean run as a baseline.",
    body_html:
      '<p>Start with the <a href="/help">beginner guide</a>, then choose a short map and aim for a clean finish before chasing a time.</p>',
  },
  {
    id: 900001,
    slug: "choosing-a-practice-map",
    kind: "article",
    title: "Choosing a practice map",
    excerpt:
      "Match the map to the skill you want to practice, whether that's maintaining speed or finding cleaner landings.",
    body_html:
      "<p>Pick a map that lets you repeat the section you're learning. Short routes give you more chances to test a small change.</p>",
  },
] satisfies Array<
  Pick<
    Schemas["Post"],
    "id" | "slug" | "kind" | "title" | "excerpt" | "body_html" | "video_url"
  >
>;

const samples: Schemas["Post"][] = posts.map((post, index) => ({
  ...post,
  author: { name: "SourceJump", steamid64: "76561199900000001" },
  created_at: `2026-11-${24 - index}T12:00:00Z`,
  updated_at: `2026-11-${24 - index}T12:00:00Z`,
  body: post.excerpt,
}));

export function previewPostList(
  kind?: Schemas["PostKind"],
  before?: string,
): Schemas["PostList"] {
  const matching = samples.filter(
    (post) =>
      (!kind || post.kind === kind) && (!before || post.id < Number(before)),
  );
  const posts = matching.slice(0, 4);
  return {
    posts,
    next_cursor:
      matching.length > posts.length ? String(posts.at(-1)?.id) : null,
  };
}

export function previewPost(path: string) {
  const id = Number(path.split("-", 1)[0]);
  return samples.find((post) => post.id === id);
}
