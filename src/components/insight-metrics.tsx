"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CheckCheck,
  ChevronRight,
  Scale,
  TrendingUp,
} from "lucide-react";
import { Modal } from "@/components/modal";
import { ProgressBar } from "@/components/ui";
import { cn } from "@/lib/utils";

export type InsightMetricId = "finished" | "open" | "split";

export type InsightBreakdownItem = {
  id: string;
  label: string;
  meta?: string;
  value?: string;
  href?: string;
};

export type InsightBreakdownGroup = {
  id: string;
  label: string;
  items: InsightBreakdownItem[];
};

export type InsightBreakdownRow = {
  id: string;
  label: string;
  value: string;
  detail?: string;
  percent?: number;
  items?: InsightBreakdownItem[];
  groups?: InsightBreakdownGroup[];
};

export type InsightMetric = {
  id: InsightMetricId;
  label: string;
  value: string;
  detail: string;
  tone?: "light" | "dark";
  breakdownTitle: string;
  breakdownDescription: string;
  rows: InsightBreakdownRow[];
  emptyMessage?: string;
  note?: string;
};

const ICONS = {
  finished: CheckCheck,
  open: TrendingUp,
  split: Scale,
} as const;

function BreakdownItemList({ items }: { items: InsightBreakdownItem[] }) {
  return (
    <ul className="divide-y divide-line/60 overflow-hidden rounded-xl border border-line/70 bg-paper/70">
      {items.map((item) => {
        const content = (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] font-medium text-deep">
                {item.label}
              </span>
              {item.meta && (
                <span className="mt-0.5 block truncate text-[10.5px] text-muted">
                  {item.meta}
                </span>
              )}
            </span>
            {item.value && (
              <span className="shrink-0 text-[11px] font-semibold tabular-nums text-muted">
                {item.value}
              </span>
            )}
            {item.href && (
              <ChevronRight
                className="h-3.5 w-3.5 shrink-0 text-muted"
                aria-hidden="true"
              />
            )}
          </>
        );
        return (
          <li key={item.id}>
            {item.href ? (
              <Link
                href={item.href}
                className="flex min-h-10 items-center gap-2 px-3 py-2 transition-colors hover:bg-wash"
              >
                {content}
              </Link>
            ) : (
              <div className="flex min-h-10 items-center gap-2 px-3 py-2">
                {content}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function InsightMetrics({ metrics }: { metrics: InsightMetric[] }) {
  const [activeId, setActiveId] = useState<InsightMetricId | null>(null);
  const active = metrics.find((metric) => metric.id === activeId) ?? null;

  return (
    <>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {metrics.map((metric) => {
          const dark = metric.tone === "dark";
          const Icon = ICONS[metric.id];
          return (
            <button
              key={metric.id}
              type="button"
              onClick={() => setActiveId(metric.id)}
              aria-haspopup="dialog"
              aria-label={`${metric.label}: ${metric.value}. View breakdown`}
              className={cn(
                "group flex w-full flex-col rounded-[22px] p-4 text-left shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-lift active:translate-y-0",
                dark
                  ? "bg-deep text-white"
                  : "border border-line bg-paper text-deep",
              )}
            >
              <span className="flex items-start justify-between gap-2">
                <span
                  className={cn(
                    "text-[10.5px] font-semibold uppercase tracking-[0.16em]",
                    dark ? "text-seaglass" : "text-muted",
                  )}
                >
                  {metric.label}
                </span>
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                    dark ? "bg-white/10 text-seaglass" : "bg-mist text-teal",
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
              </span>
              <span className="mt-3 font-display text-3xl font-medium leading-none tracking-[-0.04em]">
                {metric.value}
              </span>
              <span
                className={cn(
                  "mt-1.5 text-[10px]",
                  dark ? "text-white/90" : "text-muted",
                )}
              >
                {metric.detail}
              </span>
              <span
                className={cn(
                  "mt-3 inline-flex items-center gap-1 text-[10.5px] font-semibold",
                  dark ? "text-seaglass" : "text-teal",
                )}
              >
                View breakdown
                <ChevronRight
                  className="h-3 w-3 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </button>
          );
        })}
      </div>

      <Modal
        open={Boolean(active)}
        onClose={() => setActiveId(null)}
        title={active?.breakdownTitle ?? ""}
        description={active?.breakdownDescription}
        size="md"
      >
        {active && (
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-2xl bg-wash px-4 py-3">
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">
                  {active.label}
                </p>
                <p className="mt-1 font-display text-2xl font-medium tracking-[-0.03em] text-deep">
                  {active.value}
                </p>
              </div>
              <p className="text-[11px] text-muted">{active.detail}</p>
            </div>

            {active.rows.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-line px-4 py-4 text-[12px] leading-5 text-muted">
                {active.emptyMessage ?? "Activities will appear here once there is data to show."}
              </p>
            ) : (
              <ul className="mt-4 space-y-3.5">
                {active.rows.map((row) => (
                  <li key={row.id}>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                      <span className="text-[12.5px] font-semibold text-deep">
                        {row.label}
                      </span>
                      <span className="text-[12px] font-semibold text-deep">
                        {row.value}
                      </span>
                    </div>
                    {typeof row.percent === "number" && (
                      <ProgressBar
                        value={Math.min(100, Math.max(0, row.percent))}
                        className="mt-1.5 h-1.5"
                        barClassName={
                          row.id === "unassigned" ? "bg-[#d3a35d]" : "bg-teal"
                        }
                        label={`${row.label} share`}
                      />
                    )}
                    {row.detail && (
                      <p className="mt-1 text-[11px] text-muted">{row.detail}</p>
                    )}
                    {row.groups && row.groups.length > 0 ? (
                      <div className="mt-2 space-y-2">
                        {row.groups.map((group) => (
                          <div key={group.id}>
                            <p className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                              {group.label}
                            </p>
                            <BreakdownItemList items={group.items} />
                          </div>
                        ))}
                      </div>
                    ) : row.items && row.items.length > 0 ? (
                      <div className="mt-2">
                        <BreakdownItemList items={row.items} />
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}

            {active.note && (
              <p className="mt-4 border-t border-line pt-3 text-[11px] leading-5 text-muted">
                {active.note}
              </p>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
