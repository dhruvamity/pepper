"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useDeferredValue, useEffect, useRef, useState } from "react";
import { TopBar } from "@/components/nav/top-bar";
import { Browse, RecentSearches, SearchField, SearchResults, useArrowNav, useRecentSearches } from "@/components/search/search-view";

function SearchInner() {
  const params = useSearchParams();
  const router = useRouter();
  const [q, setQ] = useState(params.get("q") ?? "");
  const deferred = useDeferredValue(q);
  const field = useRef<HTMLInputElement>(null);
  const { recent, remember, clear } = useRecentSearches();
  const onKeyDown = useArrowNav(field);

  useEffect(() => {
    const t = setTimeout(() => {
      const url = deferred ? `/search?q=${encodeURIComponent(deferred)}` : "/search";
      router.replace(url, { scroll: false });
    }, 300);
    return () => clearTimeout(t);
  }, [deferred, router]);

  return (
    <div onKeyDown={onKeyDown}>
      <TopBar showBack={false}>
        <h1 className="text-2xl font-semibold md:sr-only">Search</h1>
      </TopBar>
      <div className="px-4 sm:px-6">
        <SearchField value={q} onChange={setQ} onSubmit={() => remember(q)} inputRef={field} hint />
      </div>
      {deferred.trim() ? (
        <SearchResults query={deferred} />
      ) : (
        <>
          <RecentSearches recent={recent} onPick={setQ} onClear={clear} />
          <Browse />
        </>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense>
      <SearchInner />
    </Suspense>
  );
}
