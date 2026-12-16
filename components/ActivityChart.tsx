import type { ActivityMetrics, ActivityWeek } from "@/lib/github";
import { InlineNote, SectionShell } from "./Section";

const MAX_BAR = 40; // px cap for tallest bar

function formatWeek(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function ActivityChart({
  weeks,
  metrics,
  warning,
}: {
  weeks: ActivityWeek[] | null;
  metrics: ActivityMetrics | null;
  warning?: string;
}) {
  if (!weeks || !metrics) {
    return (
      <SectionShell title="Commit activity (last 52 weeks)">
        <p className="text-sm text-zinc-500">
          {warning ?? "No activity data available."}
        </p>
      </SectionShell>
    );
  }

  const max = Math.max(...weeks.map((w) => w.total), 1);
  const trend =
    metrics.trendPct === null
      ? "no prior activity to compare"
      : `${metrics.trendPct >= 0 ? "+" : ""}${metrics.trendPct}% vs previous 13 weeks`;

  return (
    <SectionShell title="Commit activity (last 52 weeks)">
      <div className="mb-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Stat label="Total commits" value={metrics.totalCommits.toLocaleString()} />
        <Stat label="Avg / week" value={String(metrics.avgPerWeek)} />
        <Stat label="Active weeks" value={`${metrics.activeWeeks} / ${weeks.length}`} />
        <Stat label="Busiest weekday" value={metrics.busiestWeekday ?? "—"} />
      </div>
      <p className="mb-4 text-xs text-zinc-500">
        Trend (last 13 weeks vs the 13 before): {trend}
      </p>

      {/* Plain-div bar chart: one column per week, height proportional to commits */}
      <div
        className="flex h-28 items-end gap-[2px]"
        role="img"
        aria-label={`${metrics.totalCommits} commits across ${weeks.length} weeks`}
      >
        {weeks.map((w) => (
          <div
            key={w.weekStart}
            title={`${formatWeek(w.weekStart)}: ${w.total} commits`}
            className="flex-1 rounded-t-sm bg-blue-500/80 hover:bg-blue-600"
            style={{ height: `${Math.max((w.total / max) * MAX_BAR, w.total > 0 ? 3 : 1)}px` }}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-zinc-400">
        <span>{formatWeek(weeks[0]?.weekStart ?? "")}</span>
        <span>{formatWeek(weeks[weeks.length - 1]?.weekStart ?? "")}</span>
      </div>
      {warning && <InlineNote text={warning} />}
    </SectionShell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-lg font-semibold">{value}</div>
      <div className="text-xs text-zinc-500">{label}</div>
    </div>
  );
}

