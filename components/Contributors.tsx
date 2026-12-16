import type { Contributor } from "@/lib/github";
import { contributorInsight } from "@/lib/metrics";
import { InlineNote, SectionShell } from "./Section";

export default function Contributors({
  contributors,
  warning,
}: {
  contributors: Contributor[] | null;
  warning?: string;
}) {
  if (!contributors || contributors.length === 0) {
    return (
      <SectionShell title="Top contributors">
        <p className="text-sm text-zinc-500">
          {warning ?? "No contributor data available."}
        </p>
      </SectionShell>
    );
  }

  const max = Math.max(...contributors.map((c) => c.contributions));
  const insight = contributorInsight(contributors);

  return (
    <SectionShell title="Top contributors">
      <ul className="space-y-3">
        {contributors.map((c) => (
          <li key={c.login} className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={c.avatarUrl}
              alt=""
              className="h-8 w-8 rounded-full"
              loading="lazy"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <a
                  href={c.url}
                  target="_blank"
                  rel="noreferrer"
                  className="truncate text-sm font-medium text-blue-600 hover:underline"
                >
                  {c.login}
                </a>
                <span className="text-sm text-zinc-600">{c.contributions}</span>
              </div>
              <div className="mt-1 h-1.5 w-full rounded-full bg-zinc-200">
                <div
                  className="h-1.5 rounded-full bg-blue-500"
                  style={{ width: `${(c.contributions / max) * 100}%` }}
                />
              </div>
            </div>
          </li>
        ))}
      </ul>
      {insight && <p className="mt-3 text-sm text-zinc-500">{insight}.</p>}
      {warning && <InlineNote text={warning} />}
    </SectionShell>
  );
}
