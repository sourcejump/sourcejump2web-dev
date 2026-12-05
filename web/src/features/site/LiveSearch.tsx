"use client";
import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import Form from "next/form";
import { useRouter } from "next/navigation";
import { Input } from "@/ui/Input";

const PAUSE_MS = 180;

/** Matches the API's cap on search length (`name_search::MAX_QUERY_CHARS`). */
const MAX_CHARS = 80;

export function LiveSearch({
  action,
  placeholder,
  maxLength = MAX_CHARS,
  q,
  keep = {},
}: {
  action: string;
  placeholder: string;
  maxLength?: number;
  q: string;
  keep?: Record<string, string>;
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
    const typed = text.trim();
    if (typed === sent) return;
    setSent(typed);
    const params = new URLSearchParams(keep);
    if (typed) params.set("q", typed);
    router.replace(params.size ? `${action}?${params}` : action, {
      scroll: false,
    });
  }

  return (
    <Form
      action={action}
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
        placeholder={placeholder}
        aria-label="Search players"
        maxLength={maxLength}
        size="sm"
      />
    </Form>
  );
}
