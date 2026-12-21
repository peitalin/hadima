import { z } from "zod";
import type { Card } from "./model";

// The back of a card holds the reference answer, then labelled metadata
// lines. Learners see the Words, Usage and Notes lines below the answer.
export function answerContent(card: Card): {
  reference: string;
  reading: string;
  notes: string;
} {
  const boundary =
    /\n\*\*(?:Romaji|Reading|Audio|Voice|Words|Usage|Notes|Source|Context|Category):\*\*/i.exec(
      card.back,
    );
  if (!boundary)
    return {
      reference: card.back,
      reading: "",
      notes: "",
    };
  const metadata = card.back.slice(boundary.index).trim();
  const reading = /^\*\*Romaji:\*\*\s*([^\n]*)/im.exec(metadata);
  const notes: string[] = [];
  for (const line of metadata.matchAll(/^\*\*Notes:\*\*\s*([^\n]*)/gim)) {
    const note = line[1]?.trim();
    if (note) notes.push(note);
  }
  return {
    reference: card.back.slice(0, boundary.index).trim(),
    reading: reading?.[1]?.trim() ?? "",
    notes: notes.join("\n\n"),
  };
}

const chunk = z.string().min(1);
const wordsSchema = z
  .array(z.union([z.tuple([chunk, chunk]), z.tuple([chunk, chunk, chunk])]))
  .min(1)
  .max(8);
export type WordGloss = { ja: string; en: string; audio?: string };

// A Words line splits a Japanese prompt into chunks, each with its English
// meaning, as a JSON list: [["オレも","I also"],["元","former","もと"]]. The
// chunks join to the prompt. An optional third text is what speech synthesis
// reads for the chunk, such as kana for a kanji that it reads wrongly alone.
// A line that is not valid gives no chunks.
export function wordGlosses(card: Pick<Card, "back">): WordGloss[] {
  const line = /^\*\*Words:\*\*\s*([^\n]+)/m.exec(card.back)?.[1];
  if (!line) return [];
  try {
    const parsed = wordsSchema.safeParse(JSON.parse(line));
    return parsed.success ? parsed.data.map(wordGloss) : [];
  } catch {
    return [];
  }
}
function wordGloss(value: string[]): WordGloss {
  const [ja = "", en = "", audio] = value;
  return audio ? { ja, en, audio } : { ja, en };
}

// A Usage line explains the grammar or the speech style of the prompt.
export function usageNote(card: Pick<Card, "back">): string {
  return /^\*\*Usage:\*\*\s*([^\n]+)/m.exec(card.back)?.[1]?.trim() ?? "";
}
