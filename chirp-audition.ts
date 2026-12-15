import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { setTimeout as delay } from "node:timers/promises";
import { cardSchema } from "./src/domain/model.ts";
import {
  japaneseAnswerReading,
  japaneseReading,
  cardVoice,
  japaneseAudioRequest,
  type JapaneseVoice,
  wordReading,
} from "./src/domain/japanese-audio.ts";
import { wordGlosses } from "./src/domain/card-content.ts";

const samples = [
  { label: "小麦粉 · wheat flour", reading: "こむぎこ" },
  { label: "強力粉 · bread flour", reading: "きょうりきこ" },
  { label: "隣 · next to", reading: "となり" },
  { label: "八分 · eight minutes", reading: "はっぷん" },
  {
    label: "Please speak a little more slowly",
    reading: "もうすこしゆっくりおねがいします。",
  },
];
const voices: JapaneseVoice[] = ["Aoede", "Charon"];
const output = resolve("output/chirp-audition");
const responseSchema = z.object({ audioContent: z.base64().min(1) });
// Chirp sometimes returns about 0.3 s of near silence for a very short text,
// such as one kana. Its MP3s have 32 kbit/s, so 0.4 s is 1,600 bytes. The
// shortest real recording, one vowel, lasts 0.5 s.
const minimumAudioBytes = 1_600;
const synthesisAttempts = 4;
const errorSchema = z.object({ error: z.object({ message: z.string() }) });

function accessToken(): string {
  try {
    return execFileSync("gcloud", ["auth", "print-access-token"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  } catch {
    throw new Error("Google authentication failed. Run gcloud auth login.");
  }
}

// The size of a saved recording, or 0 when there is none.
async function audioBytes(file: string): Promise<number> {
  try {
    return (await readFile(file)).length;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      return 0;
    throw error;
  }
}

async function audition(): Promise<void> {
  const { values } = parseArgs({
    options: { project: { type: "string" }, collection: { type: "string" } },
  });
  const project = z
    .string()
    .regex(/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/)
    .parse(values.project);
  if (values.collection) {
    await generateCollection(project, values.collection);
    return;
  }
  const token = accessToken();
  await mkdir(output, { recursive: true });
  const rows: string[] = [];
  let generated = 0;
  for (const sample of samples) {
    const cells = [`<th>${sample.label}<small>${sample.reading}</small></th>`];
    for (const voice of voices) {
      const body = japaneseAudioRequest(sample.reading, voice);
      const digest = createHash("sha256").update(body).digest("hex");
      const filename = `${digest}.mp3`;
      const file = resolve(output, filename);
      if ((await audioBytes(file)) === 0) {
        await synthesize(project, token, body, file);
        generated++;
      }
      cells.push(
        `<td><audio controls preload="none" src="${filename}" aria-label="${voice}: ${sample.reading}"></audio></td>`,
      );
    }
    rows.push(`<tr>${cells.join("")}</tr>`);
  }
  const headers = voices.map(voiceHeading).join("");
  await writeFile(
    resolve(output, "index.html"),
    `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Japanese voice audition · Hadimar</title>
<style>body{margin:40px auto;padding:0 24px;max-width:1200px;background:#fffaf0;color:#344038;font:16px system-ui}h1{font:32px Georgia}p,small{color:#667063}small{display:block;margin-top:8px}table{border-collapse:collapse;width:100%}th,td{padding:20px 12px;text-align:left;border-bottom:1px solid #ddd7c8}audio{width:240px;max-width:100%}.table{overflow:auto}</style>
<h1>Choose a Japanese voice</h1><p>Compare the same readings in two Chirp 3 HD voices. These recordings are cached; replaying them does not generate more audio.</p>
<div class="table"><table><thead><tr><th>Word / phrase</th>${headers}</tr></thead><tbody>${rows.join("")}</tbody></table></div></html>`,
  );
  console.log(
    JSON.stringify({
      generated,
      cached: samples.length * voices.length - generated,
      preview: resolve(output, "index.html"),
    }),
  );
}

function voiceHeading(voice: string): string {
  return `<th>${voice}</th>`;
}

async function synthesize(
  project: string,
  token: string,
  body: string,
  file: string,
): Promise<void> {
  for (let attempt = 1; attempt <= synthesisAttempts; attempt++) {
    const response = await fetch(
      "https://texttospeech.googleapis.com/v1/text:synthesize",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "x-goog-user-project": project,
          "Content-Type": "application/json",
        },
        body,
        signal: AbortSignal.timeout(30_000),
      },
    );
    const raw: unknown = await response.json();
    if (!response.ok) {
      const error = errorSchema.safeParse(raw);
      throw new Error(
        error.success
          ? error.data.error.message
          : `Google TTS returned ${response.status}`,
      );
    }
    const audio = Buffer.from(responseSchema.parse(raw).audioContent, "base64");
    // A silent take is not saved: browsers keep a file for a year, so a fix
    // after the deployment needs a new text. Each request gives a new take.
    if (audio.length >= minimumAudioBytes) {
      await writeFile(file, audio, { flag: "wx" });
      return;
    }
  }
  throw new Error(
    `Chirp returned silence ${synthesisAttempts} times for ${body}`,
  );
}

async function generateCollection(
  project: string,
  source: string,
): Promise<void> {
  // A saved /api/sync response, or any JSON object with the cards.
  const collection = z
    .object({ cards: z.array(cardSchema) })
    .parse(JSON.parse(await readFile(source, "utf8")));
  // Each text maps to its voices. A prompt with a Voice line needs only that
  // voice; other texts can play in either voice from the settings.
  const texts = new Map<string, Set<JapaneseVoice>>([
    ["こんにちは", new Set(voices)],
  ]);
  const add = (text: string, only: JapaneseVoice | null) => {
    const set = texts.get(text) ?? new Set<JapaneseVoice>();
    for (const voice of only ? [only] : voices) set.add(voice);
    texts.set(text, set);
  };
  // A prompt with kanji and no Reading uses the device voice in the app.
  // List these prompts, so that a missing Reading is easy to see.
  const withoutReading: string[] = [];
  for (const card of collection.cards) {
    if (card.status !== "active") continue;
    // A Japanese answer without its own recording plays a Chirp recording.
    if (
      card.answerLanguage === "ja" &&
      !card.recordings.some((recording) => recording.language === "ja")
    )
      add(japaneseAnswerReading(card), null);
    if (card.promptLanguage !== "ja") continue;
    try {
      add(japaneseReading(card), cardVoice(card));
      // Each word chunk plays alone, in the voice of the prompt.
      for (const word of wordGlosses(card))
        add(wordReading(word), cardVoice(card));
    } catch {
      withoutReading.push(card.id);
    }
  }
  if (withoutReading.length > 0)
    console.log(JSON.stringify({ deviceVoice: withoutReading }));
  const destination = resolve("public/audio/japanese");
  await mkdir(destination, { recursive: true });
  const token = accessToken();
  let generated = 0;
  let cached = 0;
  const silent: { text: string; voice: JapaneseVoice }[] = [];
  let recordings = 0;
  let characters = 0;
  for (const [reading, set] of texts) {
    recordings += set.size;
    characters += [...reading].length * set.size;
  }
  console.log(JSON.stringify({ recordings, characters }));
  let pending: Promise<void>[] = [];
  for (const [reading, set] of texts) {
    for (const voice of set) {
      const body = japaneseAudioRequest(reading, voice);
      const filename = `${createHash("sha256").update(body).digest("hex")}.mp3`;
      const file = resolve(destination, filename);
      const bytes = await audioBytes(file);
      if (bytes > 0) {
        cached++;
        if (bytes < minimumAudioBytes) silent.push({ text: reading, voice });
        continue;
      }
      const sample = resolve(output, filename);
      if ((await audioBytes(sample)) >= minimumAudioBytes) {
        await writeFile(file, await readFile(sample), { flag: "wx" });
        cached++;
        continue;
      }
      pending.push(synthesize(project, token, body, file));
      generated++;
      if (pending.length === 8) {
        // Eight requests every three seconds stays below the 200/minute quota.
        const results = await Promise.allSettled([...pending, delay(3_000)]);
        for (const result of results)
          if (result.status === "rejected") throw result.reason;
        pending = [];
        console.log(JSON.stringify({ generated, cached }));
      }
    }
  }
  await Promise.all(pending);
  console.log(JSON.stringify({ generated, cached, destination }));
  if (silent.length > 0) {
    // A saved file keeps its name. Give each card an Audio line with a new
    // text, such as one more 。, to get a new file.
    console.log(JSON.stringify({ silent }));
    process.exitCode = 1;
  }
}

await audition();
