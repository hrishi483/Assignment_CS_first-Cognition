import { NextRequest, NextResponse } from "next/server";
import {
  AnalysisResult,
  GitHubError,
  InvalidInputError,
  NetworkError,
  NotFoundError,
  RateLimitError,
  StillComputingError,
  fetchCommitActivity,
  fetchContributors,
  fetchLanguages,
  fetchRecentCommits,
  fetchRepoInfo,
  parseRepo,
  peekRateLimit,
} from "@/lib/github";
import { computeActivityMetrics } from "@/lib/metrics";

function errorMessage(err: unknown): { status: number; body: { error: string } } {
  if (err instanceof InvalidInputError) return { status: 400, body: { error: err.message } };
  if (err instanceof NotFoundError) return { status: 404, body: { error: err.message } };
  if (err instanceof RateLimitError) {
    const when = err.resetAt
      ? ` Try again after ${err.resetAt.toUTCString()}.`
      : "";
    return {
      status: 429,
      body: {
        error: `GitHub API rate limit exceeded.${when} Add a GITHUB_TOKEN to .env to raise the limit to 5000 requests/hour.`,
      },
    };
  }
  if (err instanceof StillComputingError) return { status: 503, body: { error: err.message } };
  if (err instanceof NetworkError || err instanceof GitHubError) {
    return { status: 502, body: { error: err.message || "GitHub request failed." } };
  }
  return { status: 500, body: { error: "Unexpected error while analyzing the repository." } };
}

export async function GET(req: NextRequest) {
  const input = req.nextUrl.searchParams.get("repo") ?? "";

  let owner: string, repo: string;
  try {
    ({ owner, repo } = parseRepo(input));
  } catch (err) {
    const { status, body } = errorMessage(err);
    return NextResponse.json(body, { status });
  }

  // Repo info is required; everything else is optional and fails soft.
  let info;
  try {
    info = await fetchRepoInfo(owner, repo);
  } catch (err) {
    const { status, body } = errorMessage(err);
    return NextResponse.json(body, { status });
  }

  const warnings: string[] = [];
  const note = (label: string) => (err: unknown) => {
    warnings.push(`${label}: ${err instanceof Error ? err.message : "failed to load"}`);
    return null;
  };

  const [contributorsRes, activityRes, languagesRes, commitsRes] =
    await Promise.allSettled([
      fetchContributors(owner, repo),
      fetchCommitActivity(owner, repo),
      fetchLanguages(owner, repo),
      fetchRecentCommits(owner, repo),
    ]);

  const value = <T,>(r: PromiseSettledResult<T>, label: string): T | null =>
    r.status === "fulfilled" ? r.value : (note(label)(r.reason), null);

  const contributors = value(contributorsRes, "Contributors");
  const activityWeeks = value(activityRes, "Commit activity");
  const languages = value(languagesRes, "Languages");
  const recentCommits = value(commitsRes, "Recent commits");

  const result: AnalysisResult = {
    repo: info,
    contributors: contributors?.slice(0, 10) ?? null,
    activity: activityWeeks
      ? { weeks: activityWeeks, metrics: computeActivityMetrics(activityWeeks) }
      : null,
    languages,
    recentCommits,
    warnings,
    aiEnabled: Boolean(process.env.GROQ_API_KEY),
  };

  const res = NextResponse.json(result);
  const rl = peekRateLimit();
  if (rl.remaining) res.headers.set("x-ratelimit-remaining", rl.remaining);
  if (rl.reset) res.headers.set("x-ratelimit-reset", rl.reset);
  return res;
}
