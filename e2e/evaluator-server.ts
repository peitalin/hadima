// Test boundary only. The deployed Worker never imports this file.
import { Miniflare, Response, type Request } from "miniflare";
import { appendFile, mkdir, readFile } from "node:fs/promises";
import { setTimeout } from "node:timers/promises";
import { z } from "zod";

const bodySchema = z.object({
  model: z.literal("fixture-jev-v1"),
  state: z.string(),
  questions: z.object({
    correctness: z.object({
      type: z.literal("choice"),
      instructions: z.string(),
      criteria: z.object({
        correct: z.string(),
        minor_issue: z.string(),
        partially_correct: z.string(),
        incorrect: z.string(),
        needs_review: z.string(),
      }),
    }),
  }),
});
const stateSchema = z.object({
  prompt: z.string(),
  referenceAnswer: z.string(),
  authoredContext: z.string(),
  reading: z.string(),
  cardKind: z.enum(["recognition", "production", "listening"]),
  promptLanguage: z.string(),
  answerLanguage: z.string(),
  submittedAnswer: z.string(),
});
const labels: Record<string, string> = {
  "Where is the station?": "correct",
  "Where is teh station?": "minor_issue",
  "The station.": "partially_correct",
  "A glass of water.": "incorrect",
  "It could mean several things.": "needs_review",
  "invalid provider response": "unexpected-label",
};

async function evaluator(request: Request): Promise<Response> {
  if (
    request.url !== "https://api.typesafe.ai/v1/systemone" ||
    request.method !== "POST" ||
    request.headers.get("Authorization") !== "Bearer fixture-key"
  )
    return new Response("Unexpected outbound request", { status: 502 });
  const body = bodySchema.parse(await request.json());
  const state = stateSchema.parse(JSON.parse(body.state));
  const label = labels[state.submittedAnswer] ?? "incorrect";
  await appendFile(
    "output/playwright/provider-requests.jsonl",
    JSON.stringify({
      model: body.model,
      state,
      returnedLabel:
        state.submittedAnswer === "simulate timeout" ? "timeout" : label,
    }) + "\n",
  );
  if (state.submittedAnswer === "simulate timeout") await setTimeout(16000);
  const probabilities = {
    correct: 0,
    minor_issue: 0,
    partially_correct: 0,
    incorrect: 0,
    needs_review: 0,
  };
  if (label in probabilities)
    Object.defineProperty(probabilities, label, { value: 1, enumerable: true });
  return Response.json({
    model: body.model,
    answers: {
      correctness: {
        type: "choice",
        choice: label,
        confidence: 0.95,
        probabilities,
      },
    },
  });
}

const wrapper = `
import api from './api.mjs';
let timestamp = Date.parse('2026-10-09T00:00:00Z');
function fixtureNow() { return timestamp; }
Date.now = fixtureNow;
async function handle(request, env, context) {
  if (new URL(request.url).pathname === '/__fixture/time' && request.method === 'POST') {
    const value = await request.json();
    if (typeof value.timestamp !== 'number' || !Number.isSafeInteger(value.timestamp) || value.timestamp < timestamp) return new Response('Invalid test time', { status: 400 });
    timestamp = value.timestamp;
    return Response.json({ timestamp });
  }
  return api.fetch(request, env, context);
}
export default { fetch: handle };
`;
await mkdir("output/playwright", { recursive: true });
const bundled = await readFile("dist-api/index.js", "utf8");
const miniflare = new Miniflare({
  port: 8797,
  host: "127.0.0.1",
  workers: [
    {
      config: {
        name: "evaluator-fixture",
        compatibilityDate: "2026-10-09",
        manifest: {
          mainModule: "index.mjs",
          modules: {
            "index.mjs": { type: "esm", contents: wrapper },
            "api.mjs": { type: "esm", contents: bundled },
          },
        },
        env: {
          APP_ENV: { type: "text", value: "local" },
          ALLOWED_ORIGINS: { type: "text", value: "http://127.0.0.1:8788" },
          ACCESS_TEAM_DOMAIN: { type: "text", value: "" },
          ACCESS_AUD: { type: "text", value: "" },
          JEV_MODEL: { type: "text", value: "fixture-jev-v1" },
          TYPESAFE_API_KEY: { type: "text", value: "fixture-key" },
          DB: { type: "d1", id: "fixture-db" },
          MEDIA: { type: "r2", name: "fixture-media" },
        },
      },
      dev: { outboundService: { type: "fetcher", handler: evaluator } },
    },
  ],
});
// The schema migrations. The content migrations add nothing to an empty
// database. D1 exec runs one statement per line, so each file becomes one line
// without its comments.
const db = await miniflare.getD1Database("DB");
for (const file of [
  "migrations/0001_collection.sql",
  "migrations/0015_learner_collections.sql",
])
  await db.exec(
    (await readFile(file, "utf8"))
      .replace(/--[^\n]*/g, "")
      .replaceAll("\n", " "),
  );
await miniflare.ready;
console.log("Evaluator fixture ready");
async function close(): Promise<void> {
  await miniflare.dispose();
  process.exit(0);
}
process.on("SIGTERM", close);
process.on("SIGINT", close);
