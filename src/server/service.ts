import { cardCategory, deckScope } from "../domain/categories";
import type { StudyFilters } from "../domain/model";
import { answerAttempt } from "../domain/answer-choices";
import { addDays, dateKey } from "../domain/dates";
import {
  assertNever,
  newOperationId,
  type AnswerAttempt,
  type AssessmentCorrection,
  type AttemptInput,
  type Backup,
  type Card,
  type CardId,
  type Collection,
  type DeckId,
  type ImportInput,
  type Progress,
  type Review,
  type ReviewInput,
  type Settings,
  type Speaking,
  type SpeakingInput,
  type Snapshot,
  type StudyItem,
  type StudyResponse,
  type StudyMode,
  type RecallRating,
} from "../domain/model";
import {
  advance,
  initialProgress,
  previewProgress,
  schedulerConfig,
} from "../domain/scheduler";
import type { Env, Learner } from "./auth";
import { findChartAccent, findTheme } from "../domain/themes";
import { commit, readCollection, type Mutation, type Owner } from "./database";
import { decodeBase64, encodeBase64, hash, prepareImport } from "./importer";

export class Fault extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    public readonly details: string[] = [],
  ) {
    super(code);
  }
}
export interface Context {
  env: Env;
  learner: Learner;
  owner: Owner;
}
// Each request reads and writes only the collection of its learner.
function load(context: Context): Promise<Collection> {
  return readCollection(context.env.DB, context.owner.collectionId);
}
function save(
  context: Context,
  current: Collection,
  mutation: Mutation,
): Promise<boolean> {
  return commit(context.env.DB, context.owner.collectionId, current, mutation);
}
// Imports and restores write media to R2 and many rows to D1, so only a
// learner on the list may run them.
function requireImport(context: Context): void {
  if (!context.owner.canImport) throw new Fault(403, "import-not-allowed");
}

export function toSnapshot(collection: Collection, context: Context): Snapshot {
  return {
    revision: collection.revision,
    contentRevision: collection.contentRevision,
    settings: collection.settings,
    decks: collection.decks,
    cards: collection.cards,
    progress: collection.progress,
    media: collection.media,
    schedulerConfig: collection.schedulerConfig,
    canImport: context.owner.canImport,
  };
}
function cardById(id: CardId, collection: Collection): Card {
  for (const card of collection.cards)
    if (card.id === id && card.status === "active") return card;
  throw new Fault(404, "card-not-found");
}
function progressById(id: CardId, collection: Collection): Progress {
  for (const progress of collection.progress)
    if (progress.cardId === id) return progress;
  throw new Fault(500, "invalid-stored-state");
}
function archiveCard(card: Card): Card {
  switch (card.kind) {
    case "recognition":
      return { ...card, status: "archived" };
    case "production":
      return { ...card, status: "archived" };
    case "listening":
      return { ...card, status: "archived" };
    default:
      return assertNever(card);
  }
}
function assertVersion(
  card: Card,
  progress: Progress,
  version: number,
  revision: string,
): void {
  if (progress.version !== version || card.contentRevision !== revision)
    throw new Fault(409, "stale-card");
}
export function reviewActivity(
  collection: Collection,
  now: number,
): { date: string; count: number }[] {
  const timezone = collection.settings.timezone;
  const today = dateKey(now, timezone);
  const counts = new Map<string, number>();
  for (const review of collection.reviews) {
    const key = dateKey(review.reviewedAt, timezone);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const days: { date: string; count: number }[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const date = addDays(today, -offset);
    days.push({ date, count: counts.get(date) ?? 0 });
  }
  return days;
}
function stateRank(progress: Progress): number {
  switch (progress.schedule.state) {
    case "learning":
      return 0;
    case "relearning":
      return 1;
    case "review":
      return 2;
    case "new":
      return 3;
    default:
      return assertNever(progress.schedule);
  }
}
export type StudyCandidate = { card: Card; progress: Progress };
export function sortStudy(a: StudyCandidate, b: StudyCandidate): number {
  const rank = stateRank(a.progress) - stateRank(b.progress);
  if (rank) return rank;
  if (
    a.progress.schedule.state === "new" &&
    b.progress.schedule.state === "new"
  )
    return (
      a.card.sourcePath.localeCompare(b.card.sourcePath) ||
      a.card.sourceLine - b.card.sourceLine ||
      a.card.id.localeCompare(b.card.id)
    );
  return (
    a.progress.schedule.due - b.progress.schedule.due ||
    a.card.id.localeCompare(b.card.id)
  );
}
// The speak mode has its own queue, in speaking.ts.
type QueueMode = Exclude<StudyMode, "speak">;
function matchesStudyMode(
  mode: QueueMode,
  progress: Progress,
  lastRating: RecallRating | null,
  now: number,
): boolean {
  switch (mode) {
    case "scheduled":
      return progress.schedule.state === "new" || progress.schedule.due <= now;
    case "all":
    case "favorites":
      return true;
    case "new":
      return progress.schedule.state === "new";
    case "hard":
      return lastRating === "again" || lastRating === "hard";
    default:
      return assertNever(mode);
  }
}
function sortMode(
  mode: QueueMode,
  a: StudyCandidate,
  b: StudyCandidate,
): number {
  if (mode === "hard") {
    const difficulty =
      b.progress.schedule.difficulty - a.progress.schedule.difficulty;
    if (difficulty) return difficulty;
  }
  if (mode === "all") {
    const aReviewed =
      a.progress.schedule.state === "new" ? 0 : a.progress.schedule.lastReview;
    const bReviewed =
      b.progress.schedule.state === "new" ? 0 : b.progress.schedule.lastReview;
    if (aReviewed !== bReviewed) return aReviewed - bReviewed;
  }
  return sortStudy(a, b);
}
// The rating of each card's latest review.
export function latestRatings(
  collection: Collection,
): Map<CardId, RecallRating> {
  const latest = new Map<CardId, Review>();
  for (const review of collection.reviews) {
    const previous = latest.get(review.input.cardId);
    if (!previous || review.after.version > previous.after.version)
      latest.set(review.input.cardId, review);
  }
  const ratings = new Map<CardId, RecallRating>();
  for (const [id, review] of latest) ratings.set(id, review.input.rating);
  return ratings;
}
// Active cards per deck whose latest rating was Terrible or Hard. The "hard"
// study mode selects the same cards.
export function strugglingByDeck(
  collection: Collection,
): Record<string, number> {
  const ratings = latestRatings(collection);
  const counts: Record<string, number> = {};
  for (const card of collection.cards) {
    const rating = ratings.get(card.id);
    if (card.status !== "active" || (rating !== "again" && rating !== "hard"))
      continue;
    counts[card.deckId] = (counts[card.deckId] ?? 0) + 1;
  }
  return counts;
}
export function shuffle<T>(items: T[]): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const item = items[i]!;
    items[i] = items[j]!;
    items[j] = item;
  }
}
export const sessionSize = 20;
export function study(
  collection: Collection,
  deckId: DeckId | null,
  now: number,
  mode: QueueMode,
  filters: StudyFilters,
): StudyResponse {
  const scope = deckScope(collection.decks, deckId);
  const items: StudyCandidate[] = [];
  const progressByCard = new Map<CardId, Progress>();
  for (const progress of collection.progress)
    progressByCard.set(progress.cardId, progress);
  const lastRatings = latestRatings(collection);
  let totalDue = 0;
  let newCount = 0;
  for (const card of collection.cards) {
    if (card.status !== "active" || !scope.has(card.deckId)) continue;
    if (filters.category !== null && cardCategory(card) !== filters.category)
      continue;
    if (
      mode === "favorites" &&
      !collection.settings.favoriteCardIds.includes(card.id)
    )
      continue;
    const progress = progressByCard.get(card.id);
    if (!progress) throw new Fault(500, "invalid-stored-state");
    const isNew = progress.schedule.state === "new";
    if (isNew) newCount++;
    else if (progress.schedule.due <= now) totalDue++;
    const lastRating = lastRatings.get(card.id) ?? null;
    if (matchesStudyMode(mode, progress, lastRating, now))
      items.push({ card, progress });
  }
  items.sort(sortMode.bind(null, mode));
  if (filters.shuffle) shuffle(items);
  const selected: StudyItem[] = [];
  for (const item of items) {
    selected.push({
      card: item.card,
      progress: item.progress,
      previews: previewProgress(item.progress, now),
    });
    if (selected.length === sessionSize) break;
  }
  return {
    items: selected,
    totalDue,
    newAvailable: newCount,
    revision: collection.revision,
  };
}

export async function importPreview(context: Context, input: ImportInput) {
  requireImport(context);
  const collection = await load(context);
  const prepared = await prepareImport(input, collection);
  if (!prepared.ok) throw new Fault(400, "invalid-import", prepared.error);
  return prepared.value.preview;
}
export async function applyImport(
  context: Context,
  input: ImportInput,
  expectedContentRevision: number,
): Promise<Snapshot> {
  requireImport(context);
  const current = await load(context);
  if (current.contentRevision !== expectedContentRevision)
    throw new Fault(409, "stale-import");
  const prepared = await prepareImport(input, current);
  if (!prepared.ok) throw new Fault(400, "invalid-import", prepared.error);
  const preview = prepared.value.preview;
  const cards: Card[] = [...preview.cards];
  const progress: Progress[] = [];
  for (const change of preview.changes) {
    if (change.kind === "add")
      progress.push(initialProgress(change.cardId, Date.now()));
    if (change.kind === "archive") {
      const previous = cardById(change.cardId, current);
      cards.push(archiveCard(previous));
    }
  }
  for (const media of prepared.value.media)
    await context.env.MEDIA.put(media.metadata.id, media.bytes, {
      httpMetadata: { contentType: media.metadata.contentType },
    });
  const media = [];
  for (const file of prepared.value.media) media.push(file.metadata);
  if (
    !(await save(context, current, {
      kind: "import",
      decks: preview.decks,
      cards,
      progress,
      media,
    }))
  )
    throw new Fault(409, "stale-import");
  return toSnapshot(await load(context), context);
}

function sameReview(a: ReviewInput, b: ReviewInput): boolean {
  if (
    a.id !== b.id ||
    a.cardId !== b.cardId ||
    a.rating !== b.rating ||
    a.contentRevision !== b.contentRevision ||
    a.expectedVersion !== b.expectedVersion ||
    a.kind !== b.kind
  )
    return false;
  return (
    a.kind !== "evaluated" ||
    (b.kind === "evaluated" &&
      a.attemptId === b.attemptId &&
      a.assessment === b.assessment &&
      sameCorrection(a.correction, b.correction))
  );
}
function sameCorrection(
  a: AssessmentCorrection,
  b: AssessmentCorrection,
): boolean {
  if (a.kind !== b.kind) return false;
  return (
    a.kind === "none" || (b.kind === "corrected" && a.outcome === b.outcome)
  );
}
export async function submitReview(
  context: Context,
  input: ReviewInput,
): Promise<Review> {
  for (let retry = 0; retry < 3; retry++) {
    const collection = await load(context);
    for (const review of collection.reviews)
      if (review.input.id === input.id) {
        if (!sameReview(review.input, input)) throw new Fault(409, "id-reused");
        return review;
      }
    const card = cardById(input.cardId, collection);
    const before = progressById(input.cardId, collection);
    assertVersion(card, before, input.expectedVersion, input.contentRevision);
    if (input.kind === "evaluated") {
      const attempt = collection.attempts.find(
        matchesAttempt.bind(null, input.attemptId),
      );
      if (
        !attempt ||
        attempt.cardId !== card.id ||
        attempt.contentRevision !== card.contentRevision ||
        attempt.progressVersion !== before.version ||
        attempt.evaluation.kind !== "classified" ||
        attempt.evaluation.outcome !== input.assessment
      )
        throw new Fault(409, "stale-attempt");
      const assessment =
        input.correction.kind === "corrected"
          ? input.correction.outcome
          : input.assessment;
      if (
        (assessment === "incorrect" || assessment === "partially_correct") &&
        input.rating !== "again"
      )
        throw new Fault(400, "rating-mismatch");
    }
    const now = Date.now();
    const after = advance(before, input.rating, now);
    const review: Review = {
      input,
      reviewedAt: now,
      content: card,
      before,
      after,
      schedulerConfigId: schedulerConfig.id,
    };
    if (await save(context, collection, { kind: "review", review }))
      return review;
  }
  throw new Fault(409, "stale-card");
}
export async function submitSpeaking(
  context: Context,
  input: SpeakingInput,
): Promise<Speaking> {
  for (let retry = 0; retry < 3; retry++) {
    const collection = await load(context);
    const card = cardById(input.cardId, collection);
    const latest = collection.speaking.find(
      matchesProgress.bind(null, card.id),
    );
    if (latest?.reviewId === input.id) return latest;
    const now = Date.now();
    const before = latest?.progress ?? initialProgress(card.id, now);
    assertVersion(card, before, input.expectedVersion, input.contentRevision);
    const speaking: Speaking = {
      cardId: card.id,
      reviewId: input.id,
      rating: input.rating,
      progress: advance(before, input.rating, now),
    };
    if (await save(context, collection, { kind: "speaking", speaking }))
      return speaking;
  }
  throw new Fault(409, "stale-card");
}
function matchesAttempt(id: string, attempt: AnswerAttempt): boolean {
  return attempt.id === id;
}
function sameAttempt(attempt: AnswerAttempt, input: AttemptInput): boolean {
  return (
    attempt.cardId === input.cardId &&
    attempt.contentRevision === input.contentRevision &&
    attempt.progressVersion === input.expectedVersion &&
    attempt.submittedText === input.answer &&
    attempt.rubricVersion ===
      (input.answerMode === "choice" ? "choice-v1" : "meaning-v1")
  );
}
export async function createAttempt(
  context: Context,
  input: AttemptInput,
): Promise<AnswerAttempt> {
  for (let retry = 0; retry < 3; retry++) {
    const current = await load(context);
    const existing = current.attempts.find(matchesAttempt.bind(null, input.id));
    if (existing) {
      if (!sameAttempt(existing, input)) throw new Fault(409, "id-reused");
      return existing;
    }
    const card = cardById(input.cardId, current);
    assertVersion(
      card,
      progressById(card.id, current),
      input.expectedVersion,
      input.contentRevision,
    );
    // The browser picks the choices and the answer key grades them. An open
    // window with older code can show other choices, and its answers stay valid.
    const attempt = answerAttempt(card, input);
    if (await save(context, current, { kind: "attempt", attempt }))
      return attempt;
  }
  throw new Fault(409, "stale-card");
}

export async function updateSettings(
  context: Context,
  settings: Settings,
): Promise<Settings> {
  const current = await load(context);
  // A new theme or chart accent must be in the catalog. An unknown ID that is
  // already stored can stay, so retired IDs do not block other changes.
  if (
    (settings.themeId !== current.settings.themeId &&
      !findTheme(settings.themeId)) ||
    (settings.chartAccentId !== null &&
      settings.chartAccentId !== current.settings.chartAccentId &&
      !findChartAccent(settings.chartAccentId))
  )
    throw new Fault(400, "invalid-settings");
  if (settings.version !== current.settings.version)
    throw new Fault(409, "stale-settings");
  const next: Settings = {
    version: settings.version + 1,
    locale: settings.locale,
    themeId: settings.themeId,
    chartAccentId: settings.chartAccentId,
    timezone: settings.timezone,
    favoriteCardIds: settings.favoriteCardIds,
  };
  if (
    !(await save(context, current, {
      kind: "settings",
      settings: next,
    }))
  )
    throw new Fault(409, "stale-settings");
  return next;
}

export async function exportBackup(context: Context): Promise<Backup> {
  const collection = await load(context);
  const mediaFiles: Backup["mediaFiles"] = [];
  for (const media of collection.media) {
    const object = await context.env.MEDIA.get(media.id);
    if (!object) throw new Fault(500, "missing-media");
    mediaFiles.push({
      id: media.id,
      base64: encodeBase64(new Uint8Array(await object.arrayBuffer())),
    });
  }
  return {
    format: "hadimar-v1",
    exportedAt: Date.now(),
    collection,
    mediaFiles,
  };
}
function uniqueIds(values: string[]): boolean {
  return new Set(values).size === values.length;
}
function cardIdentity(card: Card): string {
  return card.id;
}
function deckIdentity(deck: Collection["decks"][number]): string {
  return deck.id;
}
function progressIdentity(entry: Pick<Progress, "cardId">): string {
  return entry.cardId;
}
function mediaIdentity(media: Collection["media"][number]): string {
  return media.id;
}
function reviewIdentity(review: Review): string {
  return review.input.id;
}
function attemptIdentity(attempt: AnswerAttempt): string {
  return attempt.id;
}
function verifyBackup(collection: Collection): void {
  if (
    !uniqueIds(collection.reviews.map(reviewIdentity)) ||
    !uniqueIds(collection.attempts.map(attemptIdentity))
  )
    throw new Fault(400, "invalid-backup");
  const deckIds = new Map<DeckId, Collection["decks"][number]>();
  for (const deck of collection.decks) deckIds.set(deck.id, deck);
  const mediaIds = new Set(collection.media.map(mediaIdentity));
  for (const deck of collection.decks) {
    const seen = new Set<DeckId>([deck.id]);
    let parent = deck.parent;
    while (parent.kind === "child") {
      const ancestor = deckIds.get(parent.deckId);
      if (!ancestor || seen.has(parent.deckId))
        throw new Fault(400, "invalid-backup");
      seen.add(parent.deckId);
      parent = ancestor.parent;
    }
    for (const reference of deck.mediaPaths)
      if (!mediaIds.has(reference.mediaId))
        throw new Fault(400, "invalid-backup");
  }
  for (const card of collection.cards) verifyCardMedia(card, mediaIds);
  for (const attempt of collection.attempts)
    verifyCardMedia(attempt.content, mediaIds);
  for (const review of collection.reviews) {
    verifyCardMedia(review.content, mediaIds);
    if (
      review.content.id !== review.input.cardId ||
      review.after.version !== review.before.version + 1 ||
      review.input.expectedVersion !== review.before.version ||
      review.input.contentRevision !== review.content.contentRevision
    )
      throw new Fault(400, "invalid-backup");
    if (review.input.kind === "evaluated") {
      const attempt = collection.attempts.find(
        matchesAttempt.bind(null, review.input.attemptId),
      );
      if (
        !attempt ||
        attempt.cardId !== review.input.cardId ||
        attempt.contentRevision !== review.input.contentRevision ||
        attempt.progressVersion !== review.before.version ||
        attempt.evaluation.kind !== "classified" ||
        attempt.evaluation.outcome !== review.input.assessment
      )
        throw new Fault(400, "invalid-backup");
    }
  }
}
function verifyCardMedia(card: Card, mediaIds: Set<string>): void {
  for (const recording of card.recordings)
    if (!mediaIds.has(recording.mediaId))
      throw new Fault(400, "invalid-backup");
  for (const image of card.images)
    if (!mediaIds.has(image.mediaId)) throw new Fault(400, "invalid-backup");
  if (
    card.kind === "listening" &&
    card.promptAudio &&
    (card.promptAudio.language !== card.promptLanguage ||
      !mediaIds.has(card.promptAudio.mediaId))
  )
    throw new Fault(400, "invalid-backup");
}
// The version is above both versions, so an open window cannot review the
// restored card with its old state.
function restoredProgress(
  saved: Progress,
  existing: Progress | undefined,
): Progress {
  return {
    cardId: saved.cardId,
    version: Math.max(saved.version, existing?.version ?? 0) + 1,
    schedule: saved.schedule,
  };
}
function restoredCollection(
  backup: Collection,
  current: Collection,
): Collection {
  const progress: Progress[] = [];
  for (const saved of backup.progress)
    progress.push(
      restoredProgress(
        saved,
        current.progress.find(matchesProgress.bind(null, saved.cardId)),
      ),
    );
  const speaking: Speaking[] = [];
  for (const saved of backup.speaking)
    speaking.push({
      ...saved,
      progress: restoredProgress(
        saved.progress,
        current.speaking.find(matchesProgress.bind(null, saved.cardId))
          ?.progress,
      ),
    });
  return {
    revision: current.revision,
    contentRevision: current.contentRevision,
    settings: {
      version: Math.max(backup.settings.version, current.settings.version) + 1,
      locale: backup.settings.locale,
      themeId: backup.settings.themeId,
      chartAccentId: backup.settings.chartAccentId,
      timezone: backup.settings.timezone,
      favoriteCardIds: backup.settings.favoriteCardIds,
    },
    decks: backup.decks,
    cards: backup.cards,
    progress,
    reviews: backup.reviews,
    attempts: backup.attempts,
    speaking,
    media: backup.media,
    schedulerConfig: backup.schedulerConfig,
  };
}
function matchesProgress(id: CardId, entry: Pick<Progress, "cardId">): boolean {
  return entry.cardId === id;
}
export async function restoreBackup(
  context: Context,
  backup: Backup,
  expectedRevision: number,
): Promise<Snapshot> {
  requireImport(context);
  const collection = backup.collection;
  verifyBackup(collection);
  if (
    !uniqueIds(collection.cards.map(cardIdentity)) ||
    !uniqueIds(collection.decks.map(deckIdentity)) ||
    !uniqueIds(collection.progress.map(progressIdentity)) ||
    !uniqueIds(collection.speaking.map(progressIdentity)) ||
    !uniqueIds(collection.media.map(mediaIdentity))
  )
    throw new Fault(400, "invalid-backup");
  const deckIds = new Set(collection.decks.map(deckIdentity));
  const cardIds = new Set(collection.cards.map(cardIdentity));
  for (const card of collection.cards) {
    if (
      !deckIds.has(card.deckId) ||
      !collection.progress.some(matchesProgress.bind(null, card.id))
    )
      throw new Fault(400, "invalid-backup");
  }
  for (const progress of collection.progress)
    if (!cardIds.has(progress.cardId)) throw new Fault(400, "invalid-backup");
  for (const speaking of collection.speaking)
    if (
      !cardIds.has(speaking.cardId) ||
      speaking.progress.cardId !== speaking.cardId
    )
      throw new Fault(400, "invalid-backup");
  for (const review of collection.reviews)
    if (
      !cardIds.has(review.input.cardId) ||
      review.after.cardId !== review.input.cardId ||
      review.before.cardId !== review.input.cardId
    )
      throw new Fault(400, "invalid-backup");
  for (const attempt of collection.attempts)
    if (
      !cardIds.has(attempt.cardId) ||
      attempt.content.id !== attempt.cardId ||
      attempt.content.contentRevision !== attempt.contentRevision
    )
      throw new Fault(400, "invalid-backup");
  if (
    JSON.stringify(collection.schedulerConfig) !==
    JSON.stringify(schedulerConfig)
  )
    throw new Fault(400, "unsupported-backup");
  const files = new Map<string, Uint8Array>();
  for (const file of backup.mediaFiles) {
    const bytes = decodeBase64(file.base64);
    if ((await hash(bytes)) !== file.id || files.has(file.id))
      throw new Fault(400, "invalid-backup");
    files.set(file.id, bytes);
  }
  for (const media of collection.media)
    if (files.get(media.id)?.length !== media.size)
      throw new Fault(400, "invalid-backup");
  if (files.size !== collection.media.length)
    throw new Fault(400, "invalid-backup");
  const current = await load(context);
  if (current.revision !== expectedRevision)
    throw new Fault(409, "stale-restore");
  const recovery = await exportBackup(context);
  await context.env.MEDIA.put(
    `recovery/${newOperationId()}.json`,
    JSON.stringify(recovery),
    { httpMetadata: { contentType: "application/json" } },
  );
  for (const media of collection.media) {
    const bytes = files.get(media.id);
    if (!bytes) throw new Fault(400, "invalid-backup");
    await context.env.MEDIA.put(media.id, bytes, {
      httpMetadata: { contentType: media.contentType },
    });
  }
  if (
    !(await save(context, current, {
      kind: "restore",
      collection: restoredCollection(collection, current),
    }))
  )
    throw new Fault(409, "stale-restore");
  return toSnapshot(await load(context), context);
}

export function studyCard(collection: Collection, id: CardId): StudyItem {
  const card = cardById(id, collection);
  const progress = progressById(id, collection);
  return { card, progress, previews: previewProgress(progress, Date.now()) };
}
export async function resetProgress(
  context: Context,
  expectedRevision: number,
): Promise<void> {
  const current = await load(context);
  if (current.revision !== expectedRevision)
    throw new Fault(409, "stale-restore");
  const progress: Progress[] = [];
  for (const previous of current.progress) {
    const initial = initialProgress(previous.cardId, Date.now());
    progress.push({
      cardId: previous.cardId,
      version: previous.version + 1,
      schedule: initial.schedule,
    });
  }
  const collection: Collection = {
    revision: current.revision,
    contentRevision: current.contentRevision,
    settings: current.settings,
    decks: current.decks,
    cards: current.cards,
    progress,
    reviews: [],
    attempts: [],
    speaking: [],
    media: current.media,
    schedulerConfig: current.schedulerConfig,
  };
  if (!(await save(context, current, { kind: "restore", collection })))
    throw new Fault(409, "stale-restore");
}
