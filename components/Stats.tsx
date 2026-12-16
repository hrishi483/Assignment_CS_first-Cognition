import type { AnalysisResult, LanguageShare, RecentCommit } from "@/lib/github";
import { InlineNote, SectionShell } from "./Section";
import Contributors from "./Contributors";
import ActivityChart from "./ActivityChart";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function timeAgo(iso: string) {
  const seconds = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  const units: [number, string][] = [
    [31536000, "year"],
    [2592000, "month"],
    [86400, "day"],
    [3600, "hour"],
    [60, "minute"],
  ];
  for (const [secs, label] of units) {
    const n = Math.floor(seconds / secs);
    if (n >= 1) return `${n} ${label}${n > 1 ? "s" : ""} ago`;
  }
  return "just now";
}

export default function Stats({ result }: { result: AnalysisResult }) {
  const { repo, warnings } = result;
  const warningFor = (prefix: string) =>
    warnings.find((w) => w.startsWith(prefix))?.replace(`${prefix}: `, "");

  return (
    <div className="space-y-6">
      {/* Metadata */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <a
              href={repo.url}
              target="_blank"
              rel="noreferrer"
              className="text-xl font-bold text-blue-600 hover:underline"
            >
              {repo.fullName}
            </a>
            {repo.description && (
              <p className="mt-1 text-sm text-zinc-600">{repo.description}</p>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-x-8 gap-y-1 text-sm sm:grid-cols-3">
            <Meta label="Stars" value={repo.stars.toLocaleString()} />
            <Meta label="Forks" value={repo.forks.toLocaleString()} />
            <Meta label="Watchers" value={repo.watchers.toLocaleString()} />
            <Meta label="Open issues" value={repo.openIssues.toLocaleString()} />
            <Meta label="Language" value={repo.language ?? "—"} />
            <Meta label="License" value={repo.license ?? "—"} />
            <Meta label="Created" value={formatDate(repo.createdAt)} />
            <Meta label="Last push" value={formatDate(repo.lastPushAt)} />
            <Meta label="Default branch" value={repo.defaultBranch} />
          </dl>
        </div>
        {repo.topics.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {repo.topics.map((t) => (
              <span
                key={t}
                className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs text-zinc-600"
              >
                {t}
              </span>
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <ActivityChart
          weeks={result.activity?.weeks ?? null}
          metrics={result.activity?.metrics ?? null}
          warning={warningFor("Commit activity")}
        />
        <Contributors
          contributors={result.contributors}
          warning={warningFor("Contributors")}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Languages languages={result.languages} warning={warningFor("Languages")} />
        <RecentCommits commits={result.recentCommits} warning={warningFor("Recent commits")} />
      </div>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

function Languages({
  languages,
  warning,
}: {
  languages: LanguageShare[] | null;
  warning?: string;
}) {
  return (
    <SectionShell title="Languages">
      {!languages || languages.length === 0 ? (
        <p className="text-sm text-zinc-500">{warning ?? "No language data."}</p>
      ) : (
        <ul className="space-y-3">
          {languages.map((l) => (
            <li key={l.name}>
              <div className="mb-1 flex justify-between text-sm">
                <span className="font-medium">{l.name}</span>
                <span className="text-zinc-500">{l.percent}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-zinc-200">
                <div
                  className="h-2 rounded-full bg-emerald-500"
                  style={{ width: `${l.percent}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      {warning && languages && languages.length > 0 && <InlineNote text={warning} />}
    </SectionShell>
  );
}

function RecentCommits({
  commits,
  warning,
}: {
  commits: RecentCommit[] | null;
  warning?: string;
}) {
  return (
    <SectionShell title="Recent commits">
      {!commits || commits.length === 0 ? (
        <p className="text-sm text-zinc-500">{warning ?? "No commits found."}</p>
      ) : (
        <ul className="space-y-3">
          {commits.map((c) => (
            <li key={c.sha} className="flex gap-3">
              {c.authorAvatar && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.authorAvatar} alt="" className="h-6 w-6 rounded-full" loading="lazy" />
              )}
              <div className="min-w-0">
                <a
                  href={c.url}
                  target="_blank"
                  rel="noreferrer"
                  className="block truncate text-sm font-medium text-blue-600 hover:underline"
                >
                  {c.message}
                </a>
                <p className="text-xs text-zinc-500">
                  {c.author} · {timeAgo(c.date)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {warning && commits && commits.length > 0 && <InlineNote text={warning} />}
    </SectionShell>
  );
}
