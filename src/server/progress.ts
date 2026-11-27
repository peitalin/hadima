import { deckScope } from "../domain/categories";
import { addDays, dateKey, keyTime, weekStart } from "../domain/dates";
import type {
  Card,
  CardId,
  Collection,
  DeckId,
  Progress,
  ProgressReport,
  Review,
  Schedule,
} from "../domain/model";
import { retrievability } from "../domain/scheduler";

const weekCount = 52;
const day = 86_400_000;
// The app does not store study time. A gap of up to five minutes between two
// reviews counts as time on the second card. A longer gap starts a new
// session, and the first card of a session counts 15 seconds.
const sessionGap = 5 * 60_000;
const sessionStart = 15_000;
const longTermDays = 21;
// Lesson recall compares the first and the last 25 scheduled reviews. With
// fewer reviews, each window is half of them, and at least 10.
const recallWindow = 25;
const minimumWindow = 10;

type Week = ProgressReport["weeks"][number];
type Lesson = ProgressReport["lessons"][number];
// A review in the report's scope, with its calendar day and estimated time.
type Entry = { review: Review; day: string; milliseconds: number };

export function progressReport(
  collection: Collection,
  deckId: DeckId | null,
  now: number,
): ProgressReport {
  const timezone = collection.settings.timezone;
  const today = dateKey(now, timezone);
  const firstWeek = addDays(weekStart(today), -(weekCount - 1) * 7);
  const scope = deckScope(collection.decks, deckId);
  const cards = new Map<CardId, Card>();
  for (const card of collection.cards) cards.set(card.id, card);
  const entries = scopedEntries(collection.reviews, cards, scope, timezone);
  const history = new Map<CardId, Entry[]>();
  for (const entry of entries) {
    const list = history.get(entry.review.input.cardId);
    if (list) list.push(entry);
    else history.set(entry.review.input.cardId, [entry]);
  }
  const active: Card[] = [];
  for (const card of collection.cards)
    if (card.status === "active" && scope.has(card.deckId)) active.push(card);

  const counts = new Map<string, number>();
  for (const entry of entries)
    counts.set(entry.day, (counts.get(entry.day) ?? 0) + 1);
  const days: ProgressReport["days"] = [];
  for (
    let date = addDays(firstWeek, -7);
    date <= today;
    date = addDays(date, 1)
  )
    days.push({ date, reviews: counts.get(date) ?? 0 });

  const weeks: Week[] = [];
  const milliseconds: number[] = [];
  for (let index = 0; index < weekCount; index++) {
    weeks.push(emptyWeek(addDays(firstWeek, index * 7)));
    milliseconds.push(0);
  }
  for (const entry of entries) {
    const index = Math.round(
      (keyTime(weekStart(entry.day)) - keyTime(firstWeek)) / (7 * day),
    );
    const week = weeks[index];
    if (!week) continue;
    week.reviews++;
    milliseconds[index] = (milliseconds[index] ?? 0) + entry.milliseconds;
    if (entry.review.before.schedule.state === "new") week.newCards++;
    if (scheduledReview(entry)) {
      week.scheduled++;
      if (entry.review.input.rating !== "again") week.recalled++;
    }
  }
  for (const [index, week] of weeks.entries())
    week.seconds = Math.round((milliseconds[index] ?? 0) / 1000);
  addMemory(weeks, active, history, now);
  for (const week of weeks)
    week.wouldRecall = Math.round(week.wouldRecall * 10) / 10;

  const progress = new Map<CardId, Progress>();
  for (const entry of collection.progress) progress.set(entry.cardId, entry);
  return {
    today,
    days,
    streak: streak(entries, today),
    weeks,
    lessons: lessonReports(collection, active, history, progress),
  };
}

function byReviewTime(left: Review, right: Review): number {
  return left.reviewedAt - right.reviewedAt;
}
// A moved card counts for its current deck.
function reviewDeck(cards: Map<CardId, Card>, review: Review): DeckId {
  return cards.get(review.input.cardId)?.deckId ?? review.content.deckId;
}
// Time comes from every review, so a session that mixes decks gives each
// card only its own time.
function scopedEntries(
  reviews: Review[],
  cards: Map<CardId, Card>,
  scope: Set<DeckId>,
  timezone: string,
): Entry[] {
  const entries: Entry[] = [];
  let previous: number | null = null;
  for (const review of [...reviews].sort(byReviewTime)) {
    const gap = previous === null ? Infinity : review.reviewedAt - previous;
    previous = review.reviewedAt;
    if (!scope.has(reviewDeck(cards, review))) continue;
    entries.push({
      review,
      day: dateKey(review.reviewedAt, timezone),
      milliseconds: gap <= sessionGap ? gap : sessionStart,
    });
  }
  return entries;
}
// A due card in the review state. Early practice and the learning steps of
// new cards do not count.
function scheduledReview(entry: Entry): boolean {
  const before = entry.review.before.schedule;
  return before.state === "review" && before.due <= entry.review.reviewedAt;
}
function emptyWeek(start: string): Week {
  return {
    start,
    reviews: 0,
    seconds: 0,
    newCards: 0,
    scheduled: 0,
    recalled: 0,
    wouldRecall: 0,
    longTerm: 0,
    learned: 0,
  };
}

// The state of each card at the end of each week: the schedule after its
// last review that week or before. The current week ends now.
function addMemory(
  weeks: Week[],
  cards: Card[],
  history: Map<CardId, Entry[]>,
  now: number,
): void {
  const ends: string[] = [];
  const times: number[] = [];
  for (const [index, week] of weeks.entries()) {
    const end = addDays(week.start, 6);
    ends.push(end);
    times.push(
      index === weeks.length - 1 ? now : Math.min(now, keyTime(end) + day / 2),
    );
  }
  for (const card of cards) {
    const list = history.get(card.id);
    if (!list) continue;
    let next = 0;
    let schedule: Schedule | null = null;
    for (const [index, week] of weeks.entries()) {
      const end = ends[index] ?? week.start;
      let entry = list[next];
      while (entry && entry.day <= end) {
        schedule = entry.review.after.schedule;
        next++;
        entry = list[next];
      }
      if (!schedule || schedule.state === "new") continue;
      week.learned++;
      week.wouldRecall += retrievability(schedule, times[index] ?? now);
      if (schedule.state === "review" && schedule.scheduledDays >= longTermDays)
        week.longTerm++;
    }
  }
}

function entryDay(entry: Entry): string {
  return entry.day;
}
// A day with one review or more keeps a streak. Today's streak stays open
// until the day ends.
function streak(entries: Entry[], today: string): ProgressReport["streak"] {
  const studied = new Set(entries.map(entryDay));
  let longest = 0;
  let longestFrom: string | null = null;
  let longestTo: string | null = null;
  let run = 0;
  let runFrom = "";
  let previous = "";
  for (const date of [...studied].sort()) {
    if (previous && addDays(previous, 1) === date) run++;
    else {
      run = 1;
      runFrom = date;
    }
    if (run > longest) {
      longest = run;
      longestFrom = runFrom;
      longestTo = date;
    }
    previous = date;
  }
  let current = 0;
  let date = studied.has(today) ? today : addDays(today, -1);
  while (studied.has(date)) {
    current++;
    date = addDays(date, -1);
  }
  return { current, longest, longestFrom, longestTo };
}

// A card is learned at its first review not rated Terrible.
function recalledOnce(entry: Entry): boolean {
  return entry.review.input.rating !== "again";
}
function byEntryTime(left: Entry, right: Entry): number {
  return left.review.reviewedAt - right.review.reviewedAt;
}
function recalledShare(entries: Entry[]): number {
  let recalled = 0;
  for (const entry of entries)
    if (entry.review.input.rating !== "again") recalled++;
  return recalled / entries.length;
}
// A lesson is a deck that holds active cards directly. Lessons keep the
// order of the collection's decks.
function lessonReports(
  collection: Collection,
  cards: Card[],
  history: Map<CardId, Entry[]>,
  progress: Map<CardId, Progress>,
): Lesson[] {
  const byDeck = new Map<DeckId, Card[]>();
  for (const card of cards) {
    const list = byDeck.get(card.deckId);
    if (list) list.push(card);
    else byDeck.set(card.deckId, [card]);
  }
  const lessons: Lesson[] = [];
  for (const deck of collection.decks) {
    const own = byDeck.get(deck.id);
    if (!own) continue;
    let seen = 0;
    let difficulty = 0;
    let started: string | null = null;
    let learned: string | null = null;
    let complete = true;
    const scheduled: Entry[] = [];
    for (const card of own) {
      const schedule = progress.get(card.id)?.schedule;
      if (schedule && schedule.state !== "new") {
        seen++;
        difficulty += schedule.difficulty;
      }
      const list = history.get(card.id) ?? [];
      const first = list[0];
      if (first && (started === null || first.day < started))
        started = first.day;
      const recalled = list.find(recalledOnce);
      if (!recalled) complete = false;
      else if (learned === null || recalled.day > learned)
        learned = recalled.day;
      for (const entry of list)
        if (scheduledReview(entry)) scheduled.push(entry);
    }
    scheduled.sort(byEntryTime);
    const window = Math.min(recallWindow, Math.floor(scheduled.length / 2));
    const measured = window >= minimumWindow;
    lessons.push({
      deckId: deck.id,
      cards: own.length,
      seen,
      started,
      learned: complete ? learned : null,
      difficulty: seen ? Math.round((difficulty / seen) * 100) / 100 : null,
      recallWindow: measured ? window : 0,
      recallFirst: measured ? recalledShare(scheduled.slice(0, window)) : null,
      recallLast: measured ? recalledShare(scheduled.slice(-window)) : null,
    });
  }
  return lessons;
}
