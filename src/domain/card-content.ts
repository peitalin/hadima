import type { Card } from "./model";

export function answerContent(card: Card): {
  reference: string;
  reading: string;
  notes: string;
} {
  const boundary =
    /\n\*\*(?:Romaji|Reading|Notes|Source|Context|Category):\*\*/i.exec(
      card.back,
    );
  if (!boundary) return { reference: card.back, reading: "", notes: "" };
  const metadata = card.back.slice(boundary.index).trim();
  const reading = /^\*\*Romaji:\*\*\s*([^\n]*)/im.exec(metadata);
  return {
    reference: card.back.slice(0, boundary.index).trim(),
    reading: reading?.[1]?.trim() ?? "",
    notes: metadata
      .replace(/^\*\*Category:\*\*[^\n]*\n?/gim, "")
      .replace(/^\*\*Context:\*\*[^\n]*\n?/gim, "")
      .replace(/^\*\*Romaji:\*\*[^\n]*\n?/im, "")
      .trim(),
  };
}
