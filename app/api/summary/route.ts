import { NextRequest, NextResponse } from "next/server";
import { summaryPayload } from "@/lib/metrics";
import type { AnalysisResult } from "@/lib/github";

const SYSTEM_PROMPT = `You are a concise engineering analyst. Given repository metrics, write a 3-4 sentence plain-English health summary of the project. Mention concrete risks such as low activity, stale commits, or dependence on a single maintainer when the data supports it. No bullet points, no headers.`;

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "openai/gpt-oss-20b";

export async function POST(req: NextRequest) {
  if (!process.env.GROQ_API_KEY) {
    return NextResponse.json({ error: "AI summary is not configured." }, { status: 404 });
  }

  const body = (await req.json()) as { analysis: AnalysisResult };
  const { repo, activity, contributors } = body.analysis;
  const stats = summaryPayload(repo, activity?.metrics ?? null, contributors);

  const res = await fetch(GROQ_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: JSON.stringify(stats) },
      ],
      max_tokens: 400,
      temperature: 0.3,
      reasoning_effort: "low",
    }),
  });

  if (!res.ok) {
    return NextResponse.json({ error: "The AI summary request failed." }, { status: 502 });
  }
  const data = await res.json();
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) {
    return NextResponse.json({ error: "The AI returned an empty summary." }, { status: 502 });
  }
  return NextResponse.json({ summary: text });
}
