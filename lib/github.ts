const API = "https://api.github.com";

// ---------- Types (shared by API route and UI) ----------

export interface RepoInfo {
  name: string;
  fullName: string;
  description: string | null;
  stars: number;
  forks: number;
  watchers: number;
  openIssues: number;
  language: string | null;
  license: string | null;
  createdAt: string;
  lastPushAt: string;
  topics: string[];
  defaultBranch: string;
  url: string;
}

export interface Contributor {
  login: string;
  avatarUrl: string;
  contributions: number;
  url: string;
}

export interface ActivityWeek {
  weekStart: string; // ISO date (Sunday)
  total: number;
  days: number[]; // commits per weekday, Mon..Sun order as returned
}

export interface ActivityMetrics {
  totalCommits: number;
  avgPerWeek: number;
  activeWeeks: number;
  busiestWeekday: string | null; // e.g. "Tuesday"
  recent13: number;
  previous13: number;
  trendPct: number | null; // % change, null when previous13 is 0
}

export interface LanguageShare {
  name: string;
  bytes: number;
  percent: number;
}

export interface RecentCommit {
  sha: string;
  message: string;
  author: string;
  authorAvatar: string | null;
  date: string; // ISO
  url: string;
}

export interface AnalysisResult {
  repo: RepoInfo;
  contributors: Contributor[] | null;
  activity: { weeks: ActivityWeek[]; metrics: ActivityMetrics } | null;
  languages: LanguageShare[] | null;
  recentCommits: RecentCommit[] | null;
  warnings: string[]; // inline notes for sections that failed
  aiEnabled: boolean;
}

// ---------- Errors ----------

export class InvalidInputError extends Error {}
export class NotFoundError extends Error {}
export class RateLimitError extends Error {
  constructor(public resetAt: Date | null) {
    super("GitHub API rate limit exceeded");
  }
}
export class GitHubError extends Error {
  constructor(public status: number) {
    super(`GitHub API error: ${status}`);
  }
}
export class NetworkError extends Error {}
export class StillComputingError extends Error {}

// Last seen GitHub rate-limit headers, so the API route can forward them to the UI.
let lastRateLimit: { remaining: string | null; reset: string | null } = {
  remaining: null,
  reset: null,
};
export function peekRateLimit() {
  return lastRateLimit;
}
function noteRateLimit(res: Response) {
  lastRateLimit = {
    remaining: res.headers.get("x-ratelimit-remaining"),
    reset: res.headers.get("x-ratelimit-reset"),
  };
}

// ---------- Input parsing ----------

/** Accepts "owner/repo", full GitHub URLs, .git suffixes and extra path segments. */
export function parseRepo(input: string): { owner: string; repo: string } {
  const trimmed = input.trim();
  // Strip scheme, then github.com host if present (host optional: "github.com/o/r" works too)
  const withoutHost = trimmed
    .replace(/^https?:\/\//i, "")
    .replace(/^(www\.)?github\.com\//i, "");
  // "owner/repo" possibly followed by /tree/... or .git
  const match = withoutHost.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?(?:[/?#].*)?$/);
  if (!match) {
    throw new InvalidInputError(
      `Could not parse "${input}". Try a URL like https://github.com/pallets/flask or just pallets/flask.`
    );
  }
  return { owner: match[1], repo: match[2] };
}

// ---------- HTTP wrapper ----------

function headers(): Record<string, string> {
  const h: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (process.env.GITHUB_TOKEN) h.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return h;
}

function isRateLimited(res: Response): boolean {
  return (
    res.status === 429 ||
    (res.status === 403 && res.headers.get("x-ratelimit-remaining") === "0")
  );
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * GET a GitHub API path. Retries 202 (stats still computing) up to 3 times.
 * Cached for 5 minutes via Next fetch revalidation.
 */
export async function ghFetch<T>(path: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      headers: headers(),
      next: { revalidate: 300 },
    });
  } catch {
    throw new NetworkError("Could not reach GitHub. Check your connection and try again.");
  }

  // Stats endpoints return 202 while GitHub computes them
  for (let attempt = 0; attempt < 3 && res.status === 202; attempt++) {
    await sleep(1200);
    try {
      res = await fetch(`${API}${path}`, {
        headers: headers(),
        next: { revalidate: 300 },
      });
    } catch {
      throw new NetworkError("Could not reach GitHub. Check your connection and try again.");
    }
  }
  if (res.status === 202) {
    throw new StillComputingError("GitHub is still computing stats for this repo. Try again shortly.");
  }
  noteRateLimit(res);

  if (res.status === 404) throw new NotFoundError("Repository not found or private.");
  if (isRateLimited(res)) {
    const reset = res.headers.get("x-ratelimit-reset");
    throw new RateLimitError(reset ? new Date(Number(reset) * 1000) : null);
  }
  if (!res.ok) throw new GitHubError(res.status);
  // 204 (e.g. empty language stats) -> null
  if (res.status === 204) return null as T;
  return res.json() as Promise<T>;
}

// ---------- Raw GitHub response shapes (only fields we use) ----------

interface RawRepo {
  name: string;
  full_name: string;
  description: string | null;
  stargazers_count: number;
  forks_count: number;
  subscribers_count: number;
  open_issues_count: number;
  language: string | null;
  license: { name: string } | null;
  created_at: string;
  pushed_at: string;
  topics: string[];
  default_branch: string;
  html_url: string;
}

interface RawContributor {
  login: string;
  avatar_url: string;
  contributions: number;
  html_url: string;
}

interface RawCommitActivity {
  total: number;
  week: number;
  days: number[];
}

interface RawLanguages {
  [language: string]: number;
}

interface RawCommit {
  sha: string;
  commit: {
    message: string;
    author: { name: string; date: string } | null;
  };
  author: { avatar_url: string } | null;
  html_url: string;
}

// ---------- Fetch + normalize ----------

export async function fetchRepoInfo(owner: string, repo: string): Promise<RepoInfo> {
  const r = await ghFetch<RawRepo>(`/repos/${owner}/${repo}`);
  return {
    name: r.name,
    fullName: r.full_name,
    description: r.description,
    stars: r.stargazers_count,
    forks: r.forks_count,
    watchers: r.subscribers_count,
    openIssues: r.open_issues_count,
    language: r.language,
    license: r.license?.name ?? null,
    createdAt: r.created_at,
    lastPushAt: r.pushed_at,
    topics: r.topics ?? [],
    defaultBranch: r.default_branch,
    url: r.html_url,
  };
}

export async function fetchContributors(owner: string, repo: string): Promise<Contributor[]> {
  const list = await ghFetch<RawContributor[]>(
    `/repos/${owner}/${repo}/contributors?per_page=100`
  );
  return (list ?? []).map((c) => ({
    login: c.login,
    avatarUrl: c.avatar_url,
    contributions: c.contributions,
    url: c.html_url,
  }));
}

export async function fetchCommitActivity(owner: string, repo: string) {
  const weeks = await ghFetch<RawCommitActivity[]>(
    `/repos/${owner}/${repo}/stats/commit_activity`
  );
  return (weeks ?? []).map((w) => {
    // week is a unix timestamp (seconds)
    return {
      weekStart: new Date(w.week * 1000).toISOString(),
      total: w.total,
      days: w.days,
    };
  });
}

export async function fetchLanguages(owner: string, repo: string): Promise<LanguageShare[]> {
  const raw = await ghFetch<RawLanguages>(`/repos/${owner}/${repo}/languages`);
  if (!raw) return [];
  const entries = Object.entries(raw).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((s, [, b]) => s + b, 0);
  if (total === 0) return [];
  return entries.map(([name, bytes]) => ({
    name,
    bytes,
    percent: Math.round((bytes / total) * 1000) / 10,
  }));
}

export async function fetchRecentCommits(owner: string, repo: string): Promise<RecentCommit[]> {
  const list = await ghFetch<RawCommit[]>(
    `/repos/${owner}/${repo}/commits?per_page=8`
  );
  return (list ?? []).map((c) => ({
    sha: c.sha,
    message: c.commit.message.split("\n")[0],
    author: c.commit.author?.name ?? "unknown",
    authorAvatar: c.author?.avatar_url ?? null,
    date: c.commit.author?.date ?? "",
    url: c.html_url,
  }));
}
