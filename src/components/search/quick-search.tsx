"use client";

import { usePathname } from "next/navigation";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import { Sheet } from "../ui/sheet";
import { RecentSearches, SearchField, SearchResults, useArrowNav, useRecentSearches } from "./search-view";

function Panel({ onDone }: { onDone: () => void }) {
  const [q, setQ] = useState("");
  const deferred = useDeferredValue(q);
  const field = useRef<HTMLInputElement>(null);
  const { recent, remember, clear } = useRecentSearches();
  const onKeyDown = useArrowNav(field);
  return (
    <div
      onKeyDown={onKeyDown}
      // Following a link leaves the overlay; playing a song keeps it open for the next one.
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("a")) {
          remember(q);
          onDone();
        }
      }}
      className="min-h-[60dvh] pb-2"
    >
      <div className="px-4 pt-3 sm:px-6 sm:pt-5">
        <SearchField value={q} onChange={setQ} onSubmit={() => remember(q)} inputRef={field} autoFocus />
      </div>
      {deferred.trim() ? (
        <SearchResults query={deferred} />
      ) : (
        <>
          <RecentSearches recent={recent} onPick={setQ} onClear={clear} />
          <p className="px-4 pt-6 text-[13px] text-subdued sm:px-6">Type to search. Arrow keys move through results, Enter opens them.</p>
        </>
      )}
    </div>
  );
}

/** Search from anywhere with Cmd+K or Ctrl+K. On the search page itself it just focuses the field. */
export function QuickSearch() {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const [seenPath, setSeenPath] = useState(path);
  if (seenPath !== path) {
    setSeenPath(path);
    setOpen(false);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
      e.preventDefault();
      const field = location.pathname === "/search" ? document.querySelector<HTMLInputElement>("#main [role=search] input") : null;
      if (field) field.focus();
      else setOpen((v) => !v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <Sheet open={open} onClose={() => setOpen(false)} label="Quick search" wide>
      <Panel onDone={() => setOpen(false)} />
    </Sheet>
  );
}
