"use client";

import { useState } from "react";
import type { AnalysisResult } from "@/lib/github";
import Stats from "@/components/Stats";

export default function Home() {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [rateLimit, setRateLimit] = useState<string | null>(null);

  async function analyze(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);
    setSummary(null);
    setRateLimit(null);
    try {
      const res = await fetch(`/api/analyze?repo=${encodeURIComponent(input.trim())}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Analysis failed.");
        if (res.status === 429) setRateLimit(data.error);
        return;
      }
      setResult(data as AnalysisResult);
      const remaining = res.headers.get("x-ratelimit-remaining");
      const reset = res.headers.get("x-ratelimit-reset");
      if (remaining !== null) {
        const resetDate = reset ? new Date(Number(reset) * 1000) : null;
        setRateLimit(
          `GitHub API: ${remaining} requests remaining${
            resetDate ? ` (resets ${resetDate.toLocaleTimeString()})` : ""
          }`
        );
      }
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function summarize() {
    if (!result) return;
    setSummaryLoading(true);
    try {
      const res = await fetch("/api/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ analysis: result }),
      });
      const data = await res.json();
      setSummary(res.ok ? data.summary : (data.error ?? "Summary failed."));
    } catch {
      setSummary("Summary failed. Try again.");
    } finally {
      setSummaryLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      <header className="mb-8">
        <h1 className="text-2xl font-bold">GitHub Repo Analyzer</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Paste a public repository and get a quick health read.
        </p>
      </header>

      <form onSubmit={analyze} className="mb-8 flex gap-2">
        <label htmlFor="repo" className="sr-only">
          GitHub repository
        </label>
        <input
          id="repo"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="https://github.com/pallets/flask or pallets/flask"
          className="w-full rounded-lg border border-zinc-300 px-4 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Analyzing…" : "Analyze"}
        </button>
      </form>

      <div aria-live="polite">
        {loading && (
          <p className="text-sm text-zinc-500">Fetching data from GitHub…</p>
        )}
        {error && (
          <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}
      </div>

      {result && (
        <>
          {result.aiEnabled && (
            <section className="mb-6 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
              <button
                onClick={summarize}
                disabled={summaryLoading}
                className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-50 disabled:opacity-50"
              >
                {summaryLoading ? "Summarizing…" : "Summarize with AI"}
              </button>
              {summary && (
                <p className="mt-3 text-sm leading-relaxed text-zinc-700">
                  {summary}
                </p>
              )}
            </section>
          )}
          <Stats result={result} />
        </>
      )}

      <footer className="mt-10 text-xs text-zinc-400">
        {rateLimit ?? "GitHub API rate limit applies to unauthenticated requests."}
      </footer>
    </main>
  );
}
