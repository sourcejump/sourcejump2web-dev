"use client";
import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import Form from "next/form";
import { useRouter } from "next/navigation";
import { Input } from "@/ui/Input";

const PAUSE_MS = 180;

export function LeaderboardSearchBox({
  q,
  keep,
}: {
  q: string;
  keep: Record<string, string>;
}) {
  const router = useRouter();
  const [value, setValue] = useState(q);
  const [sent, setSent] = useState(q);
  const [renderedQ, setRenderedQ] = useState(q);
  if (q !== renderedQ) {
    setRenderedQ(q);
    if (q !== sent) {
      setValue(q);
      setSent(q);
    }
  }
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function search(text: string) {
    const typed = text.trim().slice(0, 80);
    if (typed === sent) return;
    setSent(typed);
    const params = new URLSearchParams(keep);
    if (typed) params.set("q", typed);
    router.replace(params.size ? `/leaderboards?${params}` : "/leaderboards", {
      scroll: false,
    });
  }

  return (
    <Form
      action="/leaderboards"
      prefetch={false}
      role="search"
      className="w-full sm:w-56 md:w-64"
      onSubmit={() => {
        clearTimeout(timer.current);
        setSent(value.trim());
      }}
    >
      {Object.entries(keep).map(([name, item]) => (
        <input key={name} type="hidden" name={name} value={item} />
      ))}
      <Input
        icon={Search}
        type="search"
        name="q"
        value={value}
        onChange={(event) => {
          const text = event.target.value;
          setValue(text);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => search(text), PAUSE_MS);
        }}
        placeholder="Search players"
        aria-label="Search players"
        maxLength={80}
        size="sm"
      />
    </Form>
  );
}
