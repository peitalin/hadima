import { deckScope } from "../domain/categories";
import type { Card, Deck, DeckId, Snapshot } from "../domain/model";

// Order lessons by file name. Some imports keep a longer folder prefix.
function fileName(deck: Deck): string {
  return deck.sourcePath.slice(deck.sourcePath.lastIndexOf("/") + 1);
}
export function deckOrder(left: Deck, right: Deck): number {
  return fileName(left).localeCompare(fileName(right), undefined, {
    numeric: true,
  });
}
function hasParent(
  ids: Set<DeckId>,
  parent: DeckId | null,
  deck: Deck,
): boolean {
  // A lesson whose collection is missing shows at the top level.
  if (parent === null)
    return deck.parent.kind === "root" || !ids.has(deck.parent.deckId);
  return deck.parent.kind === "child" && deck.parent.deckId === parent;
}
function deckId(deck: Deck): DeckId {
  return deck.id;
}
export function childDecks(decks: Deck[], parent: DeckId | null): Deck[] {
  const ids = new Set(decks.map(deckId));
  return decks.filter(hasParent.bind(null, ids, parent)).sort(deckOrder);
}
// A lesson title repeats its collection name ("Baking · Ingredients"). Under
// its collection, the part after the first separator is enough.
export function shortDeckTitle(deck: Deck): string {
  const separator = deck.title.indexOf(" · ");
  if (deck.parent.kind === "root" || separator < 0) return deck.title;
  return deck.title.slice(separator + 3);
}
export function deckAncestors(decks: Deck[], id: DeckId | null): DeckId[] {
  const ids: DeckId[] = [];
  let current = decks.find(matchesDeck.bind(null, id));
  while (current && current.parent.kind === "child" && ids.length < 20) {
    const parentId: DeckId = current.parent.deckId;
    ids.push(parentId);
    current = decks.find(matchesDeck.bind(null, parentId));
  }
  return ids;
}
export function matchesDeck(id: DeckId | null, deck: Deck): boolean {
  return deck.id === id;
}
export type DeckCounts = { due: number; active: number };
// Count active cards and due reviews in each deck, including its lessons.
export function deckCounts(
  decks: Deck[],
  cards: Card[],
  progress: Snapshot["progress"],
  now: number,
): Map<DeckId, DeckCounts> {
  const due = new Set<string>();
  for (const entry of progress) {
    if (entry.schedule.state !== "new" && entry.schedule.due <= now)
      due.add(entry.cardId);
  }
  const direct = new Map<DeckId, DeckCounts>();
  for (const card of cards) {
    if (card.status !== "active") continue;
    const counts = direct.get(card.deckId) ?? { due: 0, active: 0 };
    counts.active++;
    if (due.has(card.id)) counts.due++;
    direct.set(card.deckId, counts);
  }
  const totals = new Map<DeckId, DeckCounts>();
  for (const deck of decks) {
    const total = { due: 0, active: 0 };
    for (const id of deckScope(decks, deck.id)) {
      const counts = direct.get(id);
      if (!counts) continue;
      total.due += counts.due;
      total.active += counts.active;
    }
    totals.set(deck.id, total);
  }
  return totals;
}
