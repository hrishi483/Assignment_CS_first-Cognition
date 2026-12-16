# GitHub Repo Analyzer

Paste a public GitHub repo URL (or `owner/repo`) and get a quick health read:
metadata, top contributors, a 52-week commit activity chart, language breakdown,
recent commits — plus an optional AI-written summary.

## Run it

```bash
npm install
cp .env.example .env.local   # optional, see below
npm run dev
```

Open http://localhost:3000 and try `pallets/flask`.

## Docker

A multi-stage `Dockerfile` builds the app and runs it on a slim `node:20-alpine`
image:

```bash
docker build -t repo-analyzer .
docker run -p 3000:3000 repo-analyzer
```

Env vars are not baked into the image (`.dockerignore` excludes `.env*`).
Pass them at runtime:

```bash
docker run -p 3000:3000 \
  -e GITHUB_TOKEN=xxx \
  -e GROQ_API_KEY=yyy \
  repo-analyzer
```

## Environment variables

| Variable      | Purpose                                                        |
| ------------- | -------------------------------------------------------------- |
| `GITHUB_TOKEN`| Optional. Raises GitHub rate limit 60 → 5000 req/hour.          |
| `GROQ_API_KEY` | Optional. Enables the "Summarize with AI" button (Groq API, `openai/gpt-oss-20b`). |

## How it works

- `app/page.tsx` — client component: input form, loading/error states, results.
- `app/api/analyze/route.ts` — `GET /api/analyze?repo=owner/repo`. Calls the
  GitHub REST API **server-side** (token never reaches the browser, no CORS),
  fans out to 5 endpoints in parallel with `Promise.allSettled`, and returns
  one combined JSON payload. Failed optional sections degrade to inline notes.
- `app/api/summary/route.ts` — `POST` with the computed metrics; calls the
  Groq chat API (`openai/gpt-oss-20b`) and returns a plain-English health
  summary.
- `lib/github.ts` — types shared by client and server, `parseRepo()` input
  parsing, `ghFetch()` wrapper (auth header, 5-minute Next fetch cache,
  202-retry for stats endpoints, typed errors for 404 / rate-limit / network).
- `lib/metrics.ts` — pure functions: 52-week activity metrics, contributor
  concentration insight, AI summary payload.
- `components/` — small presentational components only.

Rate limits: unauthenticated GitHub calls allow 60 req/hour. Responses are
cached for 5 minutes (`revalidate: 300`), and the UI footer shows the remaining
quota. Stats endpoints can return `202` while GitHub computes them; `ghFetch`
retries up to 3 times before surfacing a "still computing" error.
