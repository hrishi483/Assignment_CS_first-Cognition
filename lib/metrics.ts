import type {
  ActivityMetrics,
  ActivityWeek,
  Contributor,
  RepoInfo,
} from "./github";

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

/** Aggregate 52 weeks of daily commit counts into headline metrics. */
export function computeActivityMetrics(weeks: ActivityWeek[]): ActivityMetrics {
  const totalCommits = weeks.reduce((s, w) => s + w.total, 0);
  const activeWeeks = weeks.filter((w) => w.total > 0).length;

  // Sum commits per weekday across all weeks. GitHub's `days` array is
  // Sun..Sat; each week's bucket starts on a Sunday.
  const perWeekday = [0, 0, 0, 0, 0, 0, 0];
  for (const w of weeks) {
    w.days.forEach((d, i) => {
      perWeekday[i] += d;
    });
  }
  const busiestIdx = perWeekday.indexOf(Math.max(...perWeekday));
  const busiestWeekday =
    perWeekday[busiestIdx] > 0 ? WEEKDAYS[busiestIdx] : null;

  const last13 = weeks.slice(-13).reduce((s, w) => s + w.total, 0);
  const prev13 = weeks.slice(-26, -13).reduce((s, w) => s + w.total, 0);
  const trendPct = prev13 === 0 ? null : Math.round(((last13 - prev13) / prev13) * 100);

  return {
    totalCommits,
    avgPerWeek: weeks.length ? Math.round((totalCommits / weeks.length) * 10) / 10 : 0,
    activeWeeks,
    busiestWeekday,
    recent13: last13,
    previous13: prev13,
    trendPct,
  };
}

/** e.g. "3 people account for half of all commits" */
export function contributorInsight(contributors: Contributor[]): string | null {
  const total = contributors.reduce((s, c) => s + c.contributions, 0);
  if (total === 0) return null;
  let running = 0;
  let needed = 0;
  for (const c of contributors) {
    running += c.contributions;
    needed++;
    if (running >= total / 2) break;
  }
  if (needed === contributors.length) return null;
  return needed === 1
    ? `${contributors[0].login} accounts for half of all commits`
    : `${needed} people account for half of all commits`;
}

/** Compact stats payload sent to the LLM for summarization. */
export function summaryPayload(
  repo: RepoInfo,
  metrics: ActivityMetrics | null,
  contributors: Contributor[] | null
) {
  const total = contributors?.reduce((s, c) => s + c.contributions, 0) ?? 0;
  const top = contributors?.slice(0, 3).map((c) => ({
    login: c.login,
    share: total ? Math.round((c.contributions / total) * 100) : 0,
  }));
  return {
    name: repo.fullName,
    description: repo.description,
    stars: repo.stars,
    forks: repo.forks,
    openIssues: repo.openIssues,
    language: repo.language,
    lastPushAt: repo.lastPushAt,
    createdAt: repo.createdAt,
    commitsLast52Weeks: metrics?.totalCommits ?? null,
    avgCommitsPerWeek: metrics?.avgPerWeek ?? null,
    activeWeeks: metrics?.activeWeeks ?? null,
    trendLast13vsPrevious13Pct: metrics?.trendPct ?? null,
    topContributors: top ?? null,
  };
}
