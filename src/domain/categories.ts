import type { Card, Deck, DeckId } from "./model";

const names: Record<string, string> = {
  "Questions & question words": "Questions · interrogatives",
  "Telling the time: 〜じ": "Hours",
  "Minutes : 〜ふん / 〜ぷん": "Minutes",
  "Irregular dates to memorize": "Dates",
  "Today, tomorrow, etc.": "Relative dates",
  "0 to 10": "Numbers 0–10",
  "Building 11 to 99": "Numbers 11–99",
  "100, 1 000, 10 000": "Numbers 100+",
  "Age: 〜さい": "Age",
  "People: 〜にん": "People",
  "General counter: 〜つ": "General counter",
  "Other very useful counters": "Counters",
  "Town & places": "City & places",
  Transport: "Transportation",
  Colours: "Colors",
  "Leisure & everyday life": "Hobbies & daily life",
  "The most common responses": "Spoken Japanese · reactions",
  "20 essential survival phrases": "Survival phrases",
  "Approximate quantities": "Approximate quantity",
  "Useful responses": "Useful reactions",
  "Demonstratives: this, that, here, there": "Demonstratives",
};

export function cardCategory(card: Card): string {
  const explicit = /^\*\*Category:\*\*\s*(.+)$/im.exec(card.back)?.[1]?.trim();
  const source = /^\*\*Source:\*\* Chapter \d+ · (.*?) · line \d+\.?$/m.exec(
    card.back,
  )?.[1];
  const label = explicit || source || "";
  return names[label] ?? label;
}

export function deckScope(decks: Deck[], deckId: DeckId | null): Set<DeckId> {
  const ids = new Set<DeckId>();
  if (!deckId) {
    for (const deck of decks) ids.add(deck.id);
    return ids;
  }
  ids.add(deckId);
  let changed = true;
  while (changed) {
    changed = false;
    for (const deck of decks) {
      if (
        deck.parent.kind === "child" &&
        ids.has(deck.parent.deckId) &&
        !ids.has(deck.id)
      ) {
        ids.add(deck.id);
        changed = true;
      }
    }
  }
  return ids;
}

export function categories(
  cards: Card[],
  decks: Deck[],
  selected: DeckId | null,
): string[] {
  const scope = deckScope(decks, selected);
  const labels = new Set<string>();
  for (const card of cards) {
    const label = cardCategory(card);
    if (card.status === "active" && scope.has(card.deckId) && label)
      labels.add(label);
  }
  return Array.from(labels).sort();
}
