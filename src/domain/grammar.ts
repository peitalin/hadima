import { cardCategory } from "./categories";
import type { Card, Deck } from "./model";

// The "Grammar points" part of a deck explains the groups of its cards. The
// title of a point is the category of the cards that practice it.
export type GrammarPoint = { title: string; text: string };
export type LessonGrammar = { deck: Deck; points: GrammarPoint[] };

export function grammarPoints(source: string): GrammarPoint[] {
  const part =
    /^## Grammar points\n([\s\S]*?)(?=^## |^<!-- card |$(?![\s\S]))/m;
  const points: GrammarPoint[] = [];
  for (const block of (part.exec(source)?.[1] ?? "").split(/^### /m).slice(1)) {
    const end = block.indexOf("\n");
    const text = end < 0 ? "" : block.slice(end).trim();
    if (text) points.push({ title: block.slice(0, end).trim(), text });
  }
  return points;
}

function lessonTag(tag: string): boolean {
  return tag.startsWith("lesson-");
}
function sameLesson(deck: Deck, other: Deck): boolean {
  if (deck.id === other.id) return true;
  if (deck.parent.kind !== "child" || other.parent.kind !== "child")
    return false;
  const lesson = deck.tags.find(lessonTag);
  return (
    lesson !== undefined &&
    deck.parent.deckId === other.parent.deckId &&
    other.tags.includes(lesson)
  );
}
// The decks of one lesson share its grammar, so the cards of a listening deck
// find the points of the grammar deck.
export function lessonGrammar(
  decks: Deck[],
  deckId: Deck["id"],
): LessonGrammar | null {
  const deck = decks.find((item) => item.id === deckId);
  if (!deck) return null;
  for (const other of decks) {
    if (!sameLesson(deck, other)) continue;
    const points = grammarPoints(other.source);
    if (points.length > 0) return { deck: other, points };
  }
  return null;
}
// The point that explains a card, if its lesson has one.
export function cardGrammar(decks: Deck[], card: Card): GrammarPoint | null {
  const category = cardCategory(card);
  if (!category) return null;
  const grammar = lessonGrammar(decks, card.deckId);
  return grammar?.points.find((point) => point.title === category) ?? null;
}
// A deck offers the grammar of its lesson only if its own cards practice it.
export function deckGrammar(
  decks: Deck[],
  cards: Card[],
  deckId: Deck["id"],
): LessonGrammar | null {
  const grammar = lessonGrammar(decks, deckId);
  if (!grammar) return null;
  const titles = new Set(grammar.points.map((point) => point.title));
  const practiced = cards.some(
    (card) =>
      card.deckId === deckId &&
      card.status === "active" &&
      titles.has(cardCategory(card)),
  );
  return practiced ? grammar : null;
}
