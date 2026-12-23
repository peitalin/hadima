import { deckCollection, deckScope } from "./categories";
import type { AnswerAttempt, AttemptInput, Card, Deck } from "./model";
import { answerContent } from "./card-content";

export type AnswerChoices =
  | { kind: "available"; answers: string[] }
  | { kind: "unavailable" };

// "Wait!" and "Wait." are the same answer, so the end marks do not count.
function normalized(text: string): string {
  const plain = text.normalize("NFKC").trim().toLocaleLowerCase();
  return plain.replace(/[\s.!?,~。、]+$/, "") || plain;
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
function isNumber(text: string): boolean {
  return /^\d+$/.test(text);
}
function byNumber(left: string, right: string): number {
  return Number(left) - Number(right);
}
// A choice button shows plain text. A long answer, or one with more lines, an
// image, a link or HTML, gives no choice.
function choiceText(card: Card): string | null {
  const answer = answerContent(card).reference.trim();
  return answer && answer.length <= 240 && !/[\n\[\]<>]/.test(answer)
    ? answer
    : null;
}
export function answerChoices(
  card: Card,
  cards: Card[],
  decks: Deck[],
  version: number,
): AnswerChoices {
  const correct = choiceText(card);
  if (!correct) return { kind: "unavailable" };
  const answers = [correct];
  const known = new Set(alternatives(correct));
  const candidates: string[] = [];
  const related: string[] = [];
  const collection = deckCollection(decks, cards, card.deckId);
  const scope = deckScope(decks, collection?.root.id ?? card.deckId);
  for (const candidate of cards) {
    if (
      candidate.id === card.id ||
      candidate.status !== "active" ||
      !scope.has(candidate.deckId) ||
      candidate.kind !== card.kind ||
      candidate.answerLanguage !== card.answerLanguage ||
      candidate.promptLanguage !== card.promptLanguage ||
      normalized(candidate.front) === normalized(card.front)
    )
      continue;
    const answer = choiceText(candidate);
    if (!answer) continue;
    if (candidate.deckId === card.deckId) candidates.push(answer);
    else related.push(answer);
  }
  const seed = `${card.id}:${version}:`;
  candidates.sort(compare.bind(null, seed));
  related.sort(compare.bind(null, seed));
  for (const candidate of [...candidates, ...related]) {
    if (overlaps(known, candidate)) continue;
    answers.push(candidate);
    for (const alternative of alternatives(candidate)) known.add(alternative);
    if (answers.length === 4) break;
  }
  if (answers.length < 2) return { kind: "unavailable" };
  // Option numbers, as in a practice test, keep their own order.
  if (answers.every(isNumber)) answers.sort(byNumber);
  else answers.sort(compare.bind(null, seed + "order:"));
  return { kind: "available", answers };
}

// A chosen answer is correct when it is the card's reference answer. The
// server and the browser grade it the same way, so the browser can show the
// result at once.
// The answer key checks a choice. Learners rate a typed answer themselves.
// The browser and the server make the same attempt from the same input.
export function answerAttempt(card: Card, input: AttemptInput): AnswerAttempt {
  const correct = input.answer === answerContent(card).reference.trim();
  return {
    id: input.id,
    cardId: card.id,
    content: card,
    contentRevision: card.contentRevision,
    progressVersion: input.expectedVersion,
    submittedText: input.answer,
    createdAt: Date.now(),
    rubricVersion: input.answerMode === "choice" ? "choice-v1" : "meaning-v1",
    evaluation:
      input.answerMode === "choice"
        ? { kind: "classified", outcome: correct ? "correct" : "incorrect" }
        : { kind: "unchecked" },
  };
}
