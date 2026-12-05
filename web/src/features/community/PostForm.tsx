"use client";

import { Bold, FileText, Italic, Link2, Play, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useId, useRef, useState } from "react";
import { api, failureMessage, type Schemas } from "@/api/client";
import { Button, ButtonLink } from "@/ui/Button";
import { Input } from "@/ui/Input";
import { Segmented } from "@/ui/Segmented";
import { Textarea } from "@/ui/Textarea";
import { BackToCommunity } from "./PostContent";
import { communityHref, postHref } from "./posts";

type Kind = Schemas["PostKind"];
const TITLE_LIMIT = 120;
const BODY_LIMIT = 20000;
const LINK_URL = "https://";

const shortcuts = [
  {
    label: "Bold",
    icon: Bold,
    before: "**",
    after: "**",
    placeholder: "bold text",
  },
  {
    label: "Italic",
    icon: Italic,
    before: "*",
    after: "*",
    placeholder: "italic text",
  },
  {
    label: "Link",
    icon: Link2,
    before: "[",
    after: `](${LINK_URL})`,
    placeholder: "link text",
  },
] as const;

export function PostForm({
  post,
  asStaff = false,
}: {
  post?: Schemas["Post"];
  asStaff?: boolean;
}) {
  const router = useRouter();
  const formId = useId();
  const editor = useRef<HTMLTextAreaElement>(null);
  const [kind, setKind] = useState<Kind>(post?.kind ?? "article");
  const [title, setTitle] = useState(post?.title ?? "");
  const [body, setBody] = useState(post?.body ?? "");
  const [videoUrl, setVideoUrl] = useState(post?.video_url ?? "");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const video = kind === "video";
  const submitLabel = post ? "Save changes" : "Publish post";

  function format({
    label,
    before,
    after,
    placeholder,
  }: (typeof shortcuts)[number]) {
    const field = editor.current;
    if (!field) return;
    const { selectionStart: start, selectionEnd: end } = field;
    const text = field.value.slice(start, end) || placeholder;
    const replacement = before + text + after;
    if (field.value.length - (end - start) + replacement.length > BODY_LIMIT)
      return;
    field.setRangeText(replacement, start, end);
    setBody(field.value);
    field.focus();
    const selectionStart = start + before.length;
    if (label === "Link" && start !== end) {
      field.setSelectionRange(
        start + replacement.length - LINK_URL.length - 1,
        start + replacement.length - 1,
      );
    } else {
      field.setSelectionRange(selectionStart, selectionStart + text.length);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const input = {
      kind,
      title,
      body,
      video_url: video ? videoUrl : null,
      reason: asStaff ? reason : null,
    };
    const result = await (
      post
        ? api.PUT("/v1/posts/{post}", {
            params: { path: { post: String(post.id) } },
            body: input,
          })
        : api.POST("/v1/posts", { body: input })
    ).catch(() => undefined);
    setBusy(false);
    if (result?.data) {
      router.push(postHref(result.data));
      router.refresh();
    } else {
      setError(
        failureMessage(result?.error, "The post couldn't be saved. Try again."),
      );
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-2">
        <BackToCommunity />
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="font-display text-3xl font-bold">
            {post ? "Edit post" : "New post"}
          </h1>
        </div>
      </header>
      <form
        onSubmit={submit}
        className="grid min-w-0 items-start gap-4 lg:grid-cols-4"
      >
        <div className="border-border bg-surface min-w-0 rounded-xl border lg:col-span-3">
          <div className="border-border flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-6">
            <span className="text-text-muted flex items-center gap-2 text-sm">
              {video ? (
                <Play aria-hidden className="text-accent size-4" />
              ) : (
                <FileText aria-hidden className="text-accent size-4" />
              )}
              Post type
            </span>
            <Segmented
              label="Kind of post"
              options={[
                { value: "article", label: "Article" },
                { value: "video", label: "Video" },
              ]}
              value={kind}
              onChange={(value) => setKind(value as Kind)}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-5 p-4 sm:p-6">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor={`${formId}-title`}
                  className="text-sm font-semibold"
                >
                  Title
                </label>
                <span className="text-text-muted text-xs tabular-nums">
                  {title.length} / {TITLE_LIMIT}
                </span>
              </div>
              <Input
                id={`${formId}-title`}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={TITLE_LIMIT}
                placeholder="Give your post a title"
                required
              />
            </div>
            {video && (
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold">YouTube link</span>
                <Input
                  type="url"
                  value={videoUrl}
                  onChange={(event) => setVideoUrl(event.target.value)}
                  placeholder="https://www.youtube.com/watch?v=…"
                  required
                />
              </label>
            )}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor={`${formId}-body`}
                  className="text-sm font-semibold"
                >
                  {video ? "Note (optional)" : "Post text"}
                </label>
                <span className="text-text-muted text-xs tabular-nums">
                  {body.length.toLocaleString("en")} /{" "}
                  {BODY_LIMIT.toLocaleString("en")}
                </span>
              </div>
              <div className="border-border bg-bg focus-within:border-border-strong min-w-0 rounded-md border">
                <div
                  role="group"
                  aria-label="Markdown formatting"
                  className="border-border flex items-center gap-1 border-b px-2 py-1"
                >
                  {shortcuts.map((shortcut) => (
                    <Button
                      key={shortcut.label}
                      variant="ghost"
                      size="sm"
                      aria-label={shortcut.label}
                      title={shortcut.label}
                      onClick={() => format(shortcut)}
                      className="px-2"
                    >
                      <shortcut.icon aria-hidden />
                    </Button>
                  ))}
                  <span className="text-text-muted ml-auto px-2 text-xs">
                    Markdown
                  </span>
                </div>
                <Textarea
                  id={`${formId}-body`}
                  ref={editor}
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  maxLength={BODY_LIMIT}
                  required={!video}
                  rows={video ? 6 : 12}
                  placeholder={
                    video ? "Add a note about the video" : "Write your post…"
                  }
                  className="block rounded-none border-0 px-3 py-3"
                />
              </div>
            </div>
            {asStaff && (
              <label className="border-border bg-bg flex flex-col gap-1.5 rounded-md border p-3">
                <span className="text-sm font-semibold">
                  Reason, for staff only
                </span>
                <span className="text-text-muted text-xs">
                  The staff log records why you edited another player&apos;s
                  post.
                </span>
                <Input
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  maxLength={500}
                  required
                />
              </label>
            )}
            {error && (
              <p role="alert" className="text-danger text-sm">
                {error}
              </p>
            )}
          </div>
          <footer className="border-border flex flex-wrap items-center justify-end gap-2 border-t px-4 py-3 sm:px-6">
            <ButtonLink
              href={post ? postHref(post) : communityHref({})}
              variant="ghost"
            >
              Cancel
            </ButtonLink>
            <Button type="submit" variant="primary" disabled={busy}>
              {!post && <Send aria-hidden />}
              {busy ? "Saving…" : submitLabel}
            </Button>
          </footer>
        </div>
        <aside className="border-border bg-surface min-w-0 rounded-xl border px-4 py-4">
          <h2 className="font-display text-sm font-bold">Formatting</h2>
          <dl className="divide-border mt-2 divide-y text-xs">
            {[
              ["Bold", "**text**"],
              ["Italic", "*text*"],
              ["Heading", "## Heading"],
              ["List", "- List item"],
              ["Link", "[text](url)"],
            ].map(([label, example]) => (
              <div
                key={label}
                className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 py-2"
              >
                <dt className="text-text-muted">{label}</dt>
                <dd>
                  <code className="font-mono">{example}</code>
                </dd>
              </div>
            ))}
          </dl>
        </aside>
      </form>
    </div>
  );
}
