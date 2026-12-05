"use client";

import { useState } from "react";
import useSWR from "swr";
import { ApiHealth, type HealthRow } from "@/components/kit/widgets/api-health";
import { backendRows, settingProblems, type HealthReport } from "@/lib/admin-metrics";

/** /api/health answers 500 when something is wrong, with the report still in the body. */
async function readHealth(): Promise<HealthReport> {
  const res = await fetch("/api/health", { cache: "no-store" });
  const report = (await res.json().catch(() => null)) as HealthReport | null;
  if (!report?.backends) throw new Error(`The health check answered ${res.status}.`);
  return report;
}

type Checks = Record<string, { ok: boolean; ms: number }[]>;

/** One row per backend. Every check pings the database and each bucket, so it repeats sparingly. */
export function BackendHealth() {
  const [history, setHistory] = useState<Checks>({});
  const { data, error, isValidating, mutate } = useSWR("admin-health", readHealth, {
    refreshInterval: 120_000,
    revalidateOnFocus: false,
    onSuccess: (report) =>
      setHistory((h) => {
        const next: Checks = { ...h };
        for (const row of backendRows(report)) if (row.check) next[row.id] = [...(next[row.id] ?? []), row.check].slice(-30);
        return next;
      }),
  });
  const rows: HealthRow[] = data ? backendRows(data).map((row) => ({ id: row.id, name: row.name, note: row.note, error: row.check?.error, checks: row.check ? (history[row.id] ?? [row.check]) : [] })) : [];
  return <ApiHealth title="Backend health" rows={rows} problems={data ? settingProblems(data) : []} unreachable={error ? (error as Error).message : undefined} checking={isValidating} onCheck={() => void mutate()} />;
}
