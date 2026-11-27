import type { Deck, DeckId, Schedule, Snapshot } from "../domain/model";
import { deckAncestors, deckOrder, matchesDeck } from "./decks";

// A lesson is a deck that holds active cards directly. Its collection is its
// top-level ancestor, and its position is its place in that collection.
export type Lesson = {
  deck: Deck;
  collection: Deck | null;
  position: number;
  total: number;
  learned: number;
  due: number;
  // Cards whose latest rating was Terrible or Hard.
  struggling: number;
  lastStudied: number | null;
};
export type Suggestion = {
  kind: "next" | "due" | "struggling";
  lesson: Lesson;
};
export type LessonPlan = {
  current: Lesson | null;
  suggestions: Suggestion[];
};

export function lessons(
  snapshot: Snapshot,
  struggling: Record<string, number>,
  now: number,
): Lesson[] {
  const schedules = new Map<string, Schedule>();
  for (const entry of snapshot.progress)
    schedules.set(entry.cardId, entry.schedule);
  const byDeck = new Map<DeckId, Lesson>();
  for (const card of snapshot.cards) {
    if (card.status !== "active") continue;
    let lesson = byDeck.get(card.deckId);
    if (!lesson) {
      const deck = snapshot.decks.find(matchesDeck.bind(null, card.deckId));
      if (!deck) continue;
      lesson = emptyLesson(snapshot.decks, deck);
      byDeck.set(deck.id, lesson);
    }
    lesson.total++;
    const schedule = schedules.get(card.id);
    if (!schedule || schedule.state === "new") continue;
    lesson.learned++;
    if (schedule.due <= now) lesson.due++;
    lesson.lastStudied = Math.max(lesson.lastStudied ?? 0, schedule.lastReview);
  }
  for (const lesson of byDeck.values())
    lesson.struggling = struggling[lesson.deck.id] ?? 0;
  const all = [...byDeck.values()].sort(lessonOrder);
  numberLessons(all);
  return all;
}
function emptyLesson(decks: Deck[], deck: Deck): Lesson {
  const root = deckAncestors(decks, deck.id).at(-1);
  return {
    deck,
    collection: root
      ? (decks.find(matchesDeck.bind(null, root)) ?? null)
      : null,
    position: 0,
    total: 0,
    learned: 0,
    due: 0,
    struggling: 0,
    lastStudied: null,
  };
}
function lessonOrder(left: Lesson, right: Lesson): number {
  const byCollection = (left.collection?.title ?? "").localeCompare(
    right.collection?.title ?? "",
  );
  return byCollection || deckOrder(left.deck, right.deck);
}
function numberLessons(all: Lesson[]): void {
  let collection: DeckId | null = null;
  let position = 0;
  for (const lesson of all) {
    const id = lesson.collection?.id ?? null;
    position = id === collection && id !== null ? position + 1 : 1;
    collection = id;
    lesson.position = position;
  }
}

export function started(lesson: Lesson): boolean {
  return lesson.learned > 0;
}
export function finished(lesson: Lesson): boolean {
  return lesson.total > 0 && lesson.learned >= lesson.total;
}
// The lesson before this one in its collection.
export function previousLesson(all: Lesson[], lesson: Lesson): Lesson | null {
  const index = all.indexOf(lesson);
  const previous = all[index - 1];
  if (!previous || previous.collection?.id !== lesson.collection?.id)
    return null;
  return previous;
}

// The plan puts the lesson in progress first. Each suggestion has one reason:
// the next lesson of a collection, a lesson with many cards rated Terrible or
// Hard, or a lesson with many due cards. Different reasons come first.
export function lessonPlan(all: Lesson[], limit = 3): LessonPlan {
  const current = all.filter(inProgress).sort(recentFirst).at(0) ?? null;
  const next = nextLessons(all);
  const candidates: Suggestion[] = [];
  const first = next.at(0);
  if (first) candidates.push({ kind: "next", lesson: first });
  const weak = all.filter(needsWork).sort(byStruggling).at(0);
  if (weak) candidates.push({ kind: "struggling", lesson: weak });
  const due = all.filter(manyDue).sort(byDue).at(0);
  if (due) candidates.push({ kind: "due", lesson: due });
  for (const lesson of next.slice(1)) candidates.push({ kind: "next", lesson });
  // A lesson appears once, in its first reason.
  const used = new Set<DeckId>(current ? [current.deck.id] : []);
  const suggestions: Suggestion[] = [];
  for (const candidate of candidates) {
    if (used.has(candidate.lesson.deck.id) || suggestions.length >= limit)
      continue;
    used.add(candidate.lesson.deck.id);
    suggestions.push(candidate);
  }
  return { current, suggestions };
}
function inProgress(lesson: Lesson): boolean {
  return started(lesson) && !finished(lesson);
}
function recentFirst(left: Lesson, right: Lesson): number {
  return (right.lastStudied ?? 0) - (left.lastStudied ?? 0);
}
// The first lesson not started in each collection, most recent collection
// first.
function nextLessons(all: Lesson[]): Lesson[] {
  const recent = new Map<DeckId, number>();
  const next = new Map<DeckId, Lesson>();
  for (const lesson of all) {
    const key = collectionKey(lesson);
    recent.set(key, Math.max(recent.get(key) ?? 0, lesson.lastStudied ?? 0));
    if (!started(lesson) && !next.has(key)) next.set(key, lesson);
  }
  return [...next.values()].sort(collectionRecency.bind(null, recent));
}
function collectionKey(lesson: Lesson): DeckId {
  return lesson.collection?.id ?? lesson.deck.id;
}
function collectionRecency(
  recent: Map<DeckId, number>,
  left: Lesson,
  right: Lesson,
): number {
  return (
    (recent.get(collectionKey(right)) ?? 0) -
    (recent.get(collectionKey(left)) ?? 0)
  );
}
function needsWork(lesson: Lesson): boolean {
  return lesson.struggling >= 3;
}
function byStruggling(left: Lesson, right: Lesson): number {
  return right.struggling - left.struggling;
}
function manyDue(lesson: Lesson): boolean {
  return lesson.due >= 5;
}
function byDue(left: Lesson, right: Lesson): number {
  return right.due - left.due;
}
