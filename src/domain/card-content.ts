import type { Card } from "./model";

// The back of a card holds the reference answer, then labelled metadata
// lines. Learners see only the Notes lines.
export function answerContent(card: Card): {
  reference: string;
  reading: string;
  notes: string;
} {
  const boundary =
    /\n\*\*(?:Romaji|Reading|Audio|Notes|Source|Context|Category):\*\*/i.exec(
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
