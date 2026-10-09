import type { Card } from "./model";
import { answerContent } from "./card-content";

export type AnswerChoices =
  | { kind: "available"; answers: string[] }
  | { kind: "unavailable" };

function normalized(text: string): string {
  return text.normalize("NFKC").trim().toLocaleLowerCase();
}
function alternatives(text: string): string[] {
  return text.split(/\s*[/;]\s*/).map(normalized);
}
function overlaps(known: Set<string>, text: string): boolean {
  return alternatives(text).some(known.has.bind(known));
}
function hash(text: string): number {
  let value = 2166136261;
  for (const character of text)
    value = Math.imul(value ^ character.charCodeAt(0), 16777619);
  return value >>> 0;
}
function compare(seed: string, left: string, right: string): number {
  return hash(seed + left) - hash(seed + right) || left.localeCompare(right);
}
export function answerChoices(
  card: Card,
  cards: Card[],
  version: number,
): AnswerChoices {
  const correct = answerContent(card).reference.trim();
  if (!correct || correct.length > 240 || /[\n!\[\]<>]/.test(correct))
    return { kind: "unavailable" };
  const answers = [correct];
  const known = new Set(alternatives(correct));
  const candidates: string[] = [];
  for (const candidate of cards) {
    if (
      candidate.id === card.id ||
      candidate.status !== "active" ||
      candidate.deckId !== card.deckId ||
      candidate.kind !== card.kind ||
      candidate.answerLanguage !== card.answerLanguage ||
      candidate.promptLanguage !== card.promptLanguage ||
      normalized(candidate.front) === normalized(card.front)
    )
      continue;
    const answer = answerContent(candidate).reference.trim();
    if (answer && answer.length <= 240 && !/[\n!\[\]<>]/.test(answer))
      candidates.push(answer);
  }
  const seed = `${card.id}:${version}:`;
  candidates.sort(compare.bind(null, seed));
  for (const candidate of candidates) {
    if (overlaps(known, candidate)) continue;
    answers.push(candidate);
    for (const alternative of alternatives(candidate)) known.add(alternative);
    if (answers.length === 4) break;
  }
  if (answers.length < 2) return { kind: "unavailable" };
  return {
    kind: "available",
    answers: answers.sort(compare.bind(null, seed + "order:")),
  };
}
