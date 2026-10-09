import { answerContent } from "../domain/card-content";
import { answerChoices } from "../domain/answer-choices";
import { z } from "zod";
import {
  assertNever,
  attemptInputSchema,
  backupSchema,
  deckIdSchema,
  cardIdSchema,
  localeSchema,
  outcomeSchema,
  mediaSchema,
  newOperationId,
  ratingSchema,
  studyModeSchema,
  studyItemSchema,
  type StudyMode,
  reviewInputSchema,
  settingsSchema,
  themeIdSchema,
  type AnswerAttempt,
  type AssessmentCorrection,
  type AttemptInput,
  type Backup,
  type CardId,
  type DeckId,
  type ImportInput,
  type ImportPreview,
  type Locale,
  type RecallRating,
  type ReviewInput,
  type Settings,
  type Snapshot,
  type StudyItem,
  type StudyResponse,
} from "../domain/model";
import { copy } from "./copy";
import { themes } from "../domain/themes";
import * as api from "./api";

const answerFormatSchema = z.enum(["reveal", "typed", "choice"]);
type Page = "study" | "library" | "import" | "stats";
type Remote<T> =
  | { kind: "loading" }
  | { kind: "ready"; value: T }
  | { kind: "failed" };
type Question = { item: StudyItem; answer: string; reading: boolean };
export type Feedback = Question & {
  attempt: AnswerAttempt | null;
  rating: RecallRating | null;
  reviewId: ReturnType<typeof newOperationId>;
  source: "typed" | "revealed";
  correction: AssessmentCorrection;
};
export type StudyState =
  | { kind: "loading" }
  | { kind: "empty" }
  | { kind: "failed" }
  | { kind: "question"; question: Question }
  | { kind: "checking"; question: Question; input: AttemptInput }
  | { kind: "feedback"; feedback: Feedback }
  | { kind: "saving"; feedback: Feedback; input: ReviewInput }
  | { kind: "complete" };
type ImportState =
  | { kind: "choose" }
  | { kind: "reading" }
  | { kind: "preview"; input: ImportInput; preview: ImportPreview }
  | { kind: "applying"; input: ImportInput; preview: ImportPreview };
type Notice =
  | { kind: "none" }
  | { kind: "error"; code: string; details: string[] }
  | {
      kind: "message";
      key: "preferencesSaved" | "restoreDone" | "syncedChanges";
    };
export interface AppState {
  collection: Remote<Snapshot>;
  page: Page;
  selectedDeck: DeckId | null;
  studyMode: StudyMode;
  answerMode: z.infer<typeof answerFormatSchema>;
  category: string | null;
  shuffle: boolean;
  queue: StudyItem[];
  sessionTotal: number;
  completed: number;
  dueCount: number;
  newCount: number;
  study: StudyState;
  pendingReview: { kind: "none" } | { kind: "ready"; input: ReviewInput };
  import: ImportState;
  notice: Notice;
  connection: "synced" | "syncing" | "offline";
  search: string;
  showArchived: boolean;
  visibleCards: number;
  history:
    | { kind: "closed" }
    | { kind: "loading"; cardId: CardId }
    | {
        kind: "ready";
        cardId: CardId;
        value: z.infer<typeof api.historySchema>;
      };
  stats: Remote<z.infer<typeof api.statsSchema>>;
  backup: { kind: "none" } | { kind: "ready"; value: Backup };
  operation: "idle" | "settings" | "export" | "restore";
  audio:
    | { kind: "idle" }
    | { kind: "loading"; id: string }
    | { kind: "playing"; id: string };
  speed: 1 | 0.75;
}
let state: AppState = {
  collection: { kind: "loading" },
  page: "study",
  selectedDeck: null,
  studyMode: "scheduled",
  answerMode: "typed",
  category: null,
  shuffle: false,
  queue: [],
  sessionTotal: 0,
  completed: 0,
  dueCount: 0,
  newCount: 0,
  study: { kind: "loading" },
  pendingReview: { kind: "none" },
  import: { kind: "choose" },
  notice: { kind: "none" },
  connection: "syncing",
  search: "",
  showArchived: false,
  visibleCards: 50,
  history: { kind: "closed" },
  stats: { kind: "loading" },
  backup: { kind: "none" },
  operation: "idle",
  audio: { kind: "idle" },
  speed: 1,
};
const listeners = new Set<() => void>();
let audioElement: HTMLAudioElement | null = null;
let audioUrl: string | null = null;
let audioGeneration = 0;
let refreshing = false;
let studyGeneration = 0;
let statsGeneration = 0;
let displayLocale: Locale = "en";
const displayPreferencesSchema = z.strictObject({
  locale: localeSchema,
  themeId: themeIdSchema,
});

export function getState(): AppState {
  return state;
}
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return removeListener.bind(null, listener);
}
function removeListener(listener: () => void): void {
  listeners.delete(listener);
}
function notify(listener: () => void): void {
  listener();
}
function update(patch: Partial<AppState>): void {
  state = { ...state, ...patch };
  listeners.forEach(notify);
}
export function locale(): Locale {
  return state.collection.kind === "ready"
    ? state.collection.value.settings.locale
    : displayLocale;
}
export function snapshot(): Snapshot {
  if (state.collection.kind !== "ready")
    throw new Error("Collection is not ready");
  return state.collection.value;
}
function errorNotice(error: unknown): Notice {
  if (error instanceof api.ApiFailure)
    return { kind: "error", code: error.code, details: error.details };
  if (error instanceof z.ZodError)
    return { kind: "error", code: "invalid-response", details: [] };
  return { kind: "error", code: "connection-failed", details: [] };
}
export function report(error: unknown): void {
  update({ notice: errorNotice(error) });
}
function applyDisplayPreferences(
  value: z.infer<typeof displayPreferencesSchema>,
): void {
  displayLocale = value.locale;
  document.documentElement.lang = value.locale;
  const theme =
    themes.find(matchesTheme.bind(null, value.themeId)) ?? themes[0];
  if (!theme) return;
  for (const [key, color] of Object.entries(theme.colors))
    document.documentElement.style.setProperty(`--${key}`, color);
  document.documentElement.style.colorScheme = theme.appearance;
  document.documentElement.dataset.theme = theme.id;
}
function matchesTheme(id: string, theme: (typeof themes)[number]): boolean {
  return theme.id === id;
}
function acceptSnapshot(value: Snapshot): void {
  const display = {
    locale: value.settings.locale,
    themeId: value.settings.themeId,
  };
  applyDisplayPreferences(display);
  writeStorage("hadimar-display-v1", display);
  update({ collection: { kind: "ready", value }, connection: "synced" });
}

const draftSchema = z.strictObject({
  cardId: z.string(),
  contentRevision: z.string(),
  version: z.number(),
  answer: z.string().max(4000),
});
function readStorage(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}
function writeStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Private browsing can restrict storage. */
  }
}
function clearStorage(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* The server remains authoritative. */
  }
}
function persistDraft(question: Question): void {
  writeStorage("hadimar-draft-v1", {
    cardId: question.item.card.id,
    contentRevision: question.item.card.contentRevision,
    version: question.item.progress.version,
    answer: question.answer,
  });
}
function questionFor(item: StudyItem): Question {
  const draft = draftSchema.safeParse(readStorage("hadimar-draft-v1"));
  const answer =
    draft.success && draft.data.cardId === item.card.id
      ? draft.data.answer
      : "";
  return { item, answer, reading: false };
}
function focusAnswer(): void {
  const input = document.querySelector<HTMLTextAreaElement>("#answer");
  if (input) input.focus({ preventScroll: true });
  else focusPage();
}
function focusFeedback(): void {
  document
    .querySelector<HTMLElement>("#feedback-heading")
    ?.focus({ preventScroll: true });
}
function applyQueue(queue: StudyResponse): void {
  const first = queue.items[0];
  update({
    queue: queue.items,
    sessionTotal: queue.items.length,
    completed: 0,
    dueCount: queue.totalDue,
    newCount: queue.newAvailable,
    study: first
      ? { kind: "question", question: questionFor(first) }
      : { kind: "empty" },
  });
  requestAnimationFrame(focusAnswer);
}
export async function loadStudy(): Promise<void> {
  const generation = ++studyGeneration;
  stopAudio();
  update({ study: { kind: "loading" } });
  try {
    const queue = await api.getStudy(state.selectedDeck, state.studyMode, {
      category: state.category,
      shuffle: state.shuffle,
    });
    if (generation === studyGeneration) {
      applyQueue(queue);
      await loadStats();
    }
  } catch (error) {
    if (generation === studyGeneration) {
      update({ study: { kind: "failed" } });
      report(error);
    }
  }
}
export async function initialize(): Promise<void> {
  const cached = displayPreferencesSchema.safeParse(
    readStorage("hadimar-display-v1"),
  );
  if (cached.success) applyDisplayPreferences(cached.data);
  try {
    const value = await api.syncSnapshot(null);
    if (!value) throw new Error("Snapshot missing");
    acceptSnapshot(value);
    const pending = reviewInputSchema.safeParse(
      readStorage("hadimar-review-v1"),
    );
    if (pending.success) {
      update({ pendingReview: { kind: "ready", input: pending.data } });
      try {
        await api.saveReview(pending.data);
        clearStorage("hadimar-review-v1");
        update({ pendingReview: { kind: "none" } });
        clearStorage("hadimar-draft-v1");
        await refresh();
      } catch (error) {
        report(error);
        if (error instanceof api.ApiFailure && error.status === 409) {
          clearStorage("hadimar-review-v1");
          update({ pendingReview: { kind: "none" } });
        }
      }
    }
    await loadStudy();
    if (state.page === "stats") await navigate("stats");
  } catch (error) {
    update({ collection: { kind: "failed" }, connection: "offline" });
    report(error);
  }
}
export async function refresh(): Promise<void> {
  if (refreshing || state.collection.kind !== "ready") return;
  refreshing = true;
  try {
    const next = await api.syncSnapshot(state.collection.value.revision);
    if (next) acceptSnapshot(next);
    else if (state.connection !== "synced") update({ connection: "synced" });
    if (state.page === "study" || state.page === "stats") await loadStats();
  } catch {
    update({ connection: "offline" });
  } finally {
    refreshing = false;
  }
}
function refreshVisible(): void {
  if (document.visibilityState === "visible") void refresh();
}
export function startSync(): void {
  window.addEventListener("focus", refreshVisible);
  document.addEventListener("visibilitychange", refreshVisible);
  window.setInterval(refreshVisible, 15000);
}

export function currentQuestion(study: StudyState): Question | null {
  switch (study.kind) {
    case "question":
    case "checking":
      return study.question;
    case "feedback":
    case "saving":
      return study.feedback;
    case "loading":
    case "empty":
    case "failed":
    case "complete":
      return null;
    default:
      return assertNever(study);
  }
}
export function isStale(question: Question): boolean {
  if (state.collection.kind !== "ready") return false;
  const collection = state.collection.value;
  const card = collection.cards.find(
    matchesCard.bind(null, question.item.card.id),
  );
  const progress = collection.progress.find(
    matchesProgress.bind(null, question.item.card.id),
  );
  return (
    !card ||
    card.status !== "active" ||
    card.contentRevision !== question.item.card.contentRevision ||
    !progress ||
    progress.version !== question.item.progress.version
  );
}
function matchesCard(id: string, card: Snapshot["cards"][number]): boolean {
  return card.id === id;
}
function matchesProgress(
  id: string,
  progress: Snapshot["progress"][number],
): boolean {
  return progress.cardId === id;
}
export function changeAnswer(answer: string): void {
  if (state.study.kind !== "question") return;
  const question: Question = {
    item: state.study.question.item,
    answer,
    reading: state.study.question.reading,
  };
  update({ study: { kind: "question", question } });
  persistDraft(question);
}
export function toggleReading(): void {
  if (state.study.kind !== "question") return;
  const old = state.study.question;
  update({
    study: {
      kind: "question",
      question: { item: old.item, answer: old.answer, reading: !old.reading },
    },
  });
}
function showFeedback(
  question: Question,
  attempt: AnswerAttempt | null,
  source: Feedback["source"],
): void {
  stopAudio();
  update({
    study: {
      kind: "feedback",
      feedback: {
        item: question.item,
        answer: question.answer,
        reading: question.reading,
        attempt,
        rating: null,
        reviewId: newOperationId(),
        source,
        correction: { kind: "none" },
      },
    },
  });
  requestAnimationFrame(focusFeedback);
}
export function reveal(): void {
  if (state.study.kind === "question")
    showFeedback(state.study.question, null, "revealed");
}
export async function check(): Promise<void> {
  if (state.study.kind !== "question" || isStale(state.study.question)) return;
  const question = state.study.question;
  if (!question.answer.trim()) {
    const input = document.querySelector<HTMLTextAreaElement>("#answer");
    if (input) {
      input.setCustomValidity(copy(locale(), "enterAnswer"));
      input.reportValidity();
      input.focus();
    }
    return;
  }
  const previous = attemptInputSchema.safeParse(
    readStorage("hadimar-attempt-v1"),
  );
  let input: AttemptInput = {
    answerMode:
      state.answerMode === "choice" &&
      answerChoices(
        question.item.card,
        snapshot().cards,
        question.item.progress.version,
      ).kind === "available"
        ? "choice"
        : "typed",
    id: newOperationId(),
    cardId: question.item.card.id,
    contentRevision: question.item.card.contentRevision,
    expectedVersion: question.item.progress.version,
    answer: question.answer.trim(),
  };
  if (
    previous.success &&
    previous.data.cardId === input.cardId &&
    previous.data.contentRevision === input.contentRevision &&
    previous.data.expectedVersion === input.expectedVersion &&
    previous.data.answer === input.answer &&
    previous.data.answerMode === input.answerMode
  )
    input = previous.data;
  writeStorage("hadimar-attempt-v1", input);
  update({ study: { kind: "checking", question, input } });
  try {
    const attempt = await api.checkAnswer(input);
    const current = getState().study;
    if (current.kind === "checking" && current.input.id === input.id)
      showFeedback(question, attempt, "typed");
  } catch (error) {
    const current = getState().study;
    if (current.kind === "checking" && current.input.id === input.id)
      update({ study: { kind: "question", question } });
    report(error);
    await refresh();
  }
}
export async function retryCheck(): Promise<void> {
  if (
    state.study.kind !== "feedback" ||
    state.study.feedback.attempt?.evaluation.kind !== "pending"
  )
    return;
  const previous = state.study.feedback;
  if (!previous.attempt) return;
  const attempt = await api.getAttempt(previous.attempt.id);
  update({
    study: {
      kind: "feedback",
      feedback: {
        item: previous.item,
        answer: previous.answer,
        reading: previous.reading,
        source: previous.source,
        correction: previous.correction,
        reviewId: previous.reviewId,
        attempt,
        rating: null,
      },
    },
  });
}
export function chooseRating(value: string): boolean {
  const rating = ratingSchema.parse(value);
  if (state.study.kind !== "feedback" || hasPendingReview(state.study.feedback))
    return false;
  const old = state.study.feedback;
  const outcome = effectiveOutcome(old);
  if (
    (outcome === "incorrect" || outcome === "partially_correct") &&
    rating !== "again"
  )
    return false;
  update({
    study: {
      kind: "feedback",
      feedback: {
        item: old.item,
        answer: old.answer,
        reading: old.reading,
        attempt: old.attempt,
        reviewId: old.reviewId,
        source: old.source,
        correction: old.correction,
        rating,
      },
    },
  });
  return true;
}
function buildReview(feedback: Feedback, rating: RecallRating): ReviewInput {
  const card = feedback.item.card;
  if (feedback.attempt?.evaluation.kind === "classified")
    return reviewInputSchema.parse({
      kind: "evaluated",
      id: feedback.reviewId,
      cardId: card.id,
      rating,
      expectedVersion: feedback.item.progress.version,
      contentRevision: card.contentRevision,
      attemptId: feedback.attempt.id,
      assessment: feedback.attempt.evaluation.outcome,
      correction: feedback.correction,
    });
  return reviewInputSchema.parse({
    kind: "self-rated",
    id: feedback.reviewId,
    cardId: card.id,
    rating,
    expectedVersion: feedback.item.progress.version,
    contentRevision: card.contentRevision,
  });
}
export function effectiveOutcome(feedback: Feedback) {
  if (feedback.correction.kind === "corrected")
    return feedback.correction.outcome;
  return feedback.attempt?.evaluation.kind === "classified"
    ? feedback.attempt.evaluation.outcome
    : null;
}
export function correctAssessment(value: string): void {
  if (
    state.study.kind !== "feedback" ||
    state.study.feedback.attempt?.evaluation.kind !== "classified" ||
    hasPendingReview(state.study.feedback)
  )
    return;
  const outcome = outcomeSchema.parse(value);
  const old = state.study.feedback;
  if (old.attempt?.evaluation.kind !== "classified") return;
  const correction: AssessmentCorrection =
    outcome === old.attempt.evaluation.outcome
      ? { kind: "none" }
      : { kind: "corrected", outcome };
  update({
    study: {
      kind: "feedback",
      feedback: {
        item: old.item,
        answer: old.answer,
        reading: old.reading,
        attempt: old.attempt,
        reviewId: old.reviewId,
        source: old.source,
        correction,
        rating: null,
      },
    },
  });
}
export function hasPendingReview(feedback: Feedback): boolean {
  return (
    state.pendingReview.kind === "ready" &&
    state.pendingReview.input.id === feedback.reviewId
  );
}
export async function continueStudy(): Promise<void> {
  if (
    state.study.kind !== "feedback" ||
    state.study.feedback.rating === null ||
    (isStale(state.study.feedback) && !hasPendingReview(state.study.feedback))
  )
    return;
  const feedback = state.study.feedback;
  const input = buildReview(feedback, state.study.feedback.rating);
  writeStorage("hadimar-review-v1", input);
  update({
    study: { kind: "saving", feedback, input },
    pendingReview: { kind: "ready", input },
    notice: { kind: "none" },
  });
  try {
    await api.saveReview(input);
    clearStorage("hadimar-review-v1");
    update({ pendingReview: { kind: "none" } });
    clearStorage("hadimar-draft-v1");
    clearStorage("hadimar-attempt-v1");
    stopAudio();
    await refresh();
    const completed = state.completed + 1;
    const next = state.queue[completed];
    update({
      completed,
      study: next
        ? { kind: "question", question: questionFor(next) }
        : { kind: "complete" },
    });
    requestAnimationFrame(focusAnswer);
  } catch (error) {
    if (error instanceof api.ApiFailure && error.status === 409) {
      clearStorage("hadimar-review-v1");
      update({ pendingReview: { kind: "none" } });
    }
    update({ study: { kind: "feedback", feedback } });
    report(error);
    await refresh();
  }
}
export async function reloadCard(): Promise<void> {
  const question = currentQuestion(state.study);
  if (!question) return;
  persistDraft(question);
  clearStorage("hadimar-review-v1");
  update({ pendingReview: { kind: "none" } });
  await refresh();
  const queue = await api.getStudy(state.selectedDeck, state.studyMode, {
    category: state.category,
    shuffle: state.shuffle,
  });
  const item = queue.items.find(
    matchesStudyItem.bind(null, question.item.card.id),
  );
  if (item) {
    const remaining = queue.items.filter(
      otherStudyItem.bind(null, item.card.id),
    );
    update({
      queue: [item, ...remaining],
      completed: 0,
      sessionTotal: queue.items.length,
      study: {
        kind: "question",
        question: { item, answer: question.answer, reading: false },
      },
      notice: { kind: "none" },
    });
    requestAnimationFrame(focusAnswer);
  } else {
    applyQueue(queue);
    update({ notice: { kind: "message", key: "syncedChanges" } });
  }
}
function matchesStudyItem(id: string, item: StudyItem): boolean {
  return item.card.id === id;
}
function otherStudyItem(id: string, item: StudyItem): boolean {
  return item.card.id !== id;
}

function focusPage(): void {
  const main = document.getElementById("main");
  document.title = `${main?.querySelector("h1")?.textContent ?? "Hadimar"} · Hadimar`;
  main?.focus();
}

export async function navigate(page: Page): Promise<void> {
  stopAudio();
  update({ page, history: { kind: "closed" }, notice: { kind: "none" } });
  requestAnimationFrame(focusPage);
  if (page === "stats" || page === "study") await loadStats();
}
export async function loadStats(): Promise<void> {
  const generation = ++statsGeneration;
  try {
    const value = await api.request("/stats", api.statsSchema);
    if (generation === statsGeneration)
      update({ stats: { kind: "ready", value } });
  } catch {
    if (generation === statsGeneration) update({ stats: { kind: "failed" } });
  }
}

export async function selectStudyMode(value: string): Promise<void> {
  const mode = studyModeSchema.parse(value);
  if (state.study.kind === "checking" || state.study.kind === "saving") return;
  update({ studyMode: mode });
  await loadStudy();
}
export async function selectDeck(value: string): Promise<void> {
  update({
    selectedDeck: value ? deckIdSchema.parse(value) : null,
    category: null,
    visibleCards: 50,
  });
  if (state.page === "study") await loadStudy();
}
export function changeSearch(value: string): void {
  update({ search: value, visibleCards: 50 });
}
export function toggleArchived(): void {
  update({ showArchived: !state.showArchived, visibleCards: 50 });
}
export async function showHistory(id: CardId): Promise<void> {
  update({ history: { kind: "loading", cardId: id } });
  const value = await api.request(`/cards/${id}/history`, api.historySchema);
  update({ history: { kind: "ready", cardId: id, value } });
  requestAnimationFrame(focusHistory);
}
function focusHistory(): void {
  document.getElementById("history-panel")?.focus();
}
export function closeHistory(): void {
  if (state.history.kind === "closed") return;
  const cardId = state.history.cardId;
  update({ history: { kind: "closed" } });
  document
    .querySelector<HTMLButtonElement>(
      `[data-action="history"][data-value="${CSS.escape(cardId)}"]`,
    )
    ?.focus();
}
export function dismiss(): void {
  update({ notice: { kind: "none" } });
}

export async function updateLocale(value: string): Promise<void> {
  const current = snapshot().settings;
  await persistSettings({
    version: current.version,
    locale: localeSchema.parse(value),
    themeId: current.themeId,
    timezone: current.timezone,
    dailyNewLimit: current.dailyNewLimit,
    favoriteCardIds: current.favoriteCardIds,
  });
}
export async function updateTheme(value: string): Promise<void> {
  const current = snapshot().settings;
  await persistSettings({
    version: current.version,
    locale: current.locale,
    themeId: themeIdSchema.parse(value),
    timezone: current.timezone,
    dailyNewLimit: current.dailyNewLimit,
    favoriteCardIds: current.favoriteCardIds,
  });
}
export async function persistSettings(settings: Settings): Promise<void> {
  if (state.operation !== "idle") return;
  update({ operation: "settings" });
  try {
    await api.saveSettings(settings);
    await refresh();
    update({ notice: { kind: "message", key: "preferencesSaved" } });
  } catch (error) {
    report(error);
    await refresh();
  } finally {
    update({ operation: "idle" });
  }
}
export async function submitPreferences(form: HTMLFormElement): Promise<void> {
  const fields = new FormData(form);
  const old = snapshot().settings;
  const parsed = settingsSchema.safeParse({
    version: old.version,
    locale: old.locale,
    themeId: old.themeId,
    timezone: fields.get("timezone"),
    dailyNewLimit: Number(fields.get("dailyNewLimit")),
    favoriteCardIds: old.favoriteCardIds,
  });
  if (!parsed.success) throw new api.ApiFailure("invalid-settings", [], 400);
  await persistSettings(parsed.data);
}
function filePath(file: File, folderRoot: string): string {
  const path = file.webkitRelativePath || file.name;
  return folderRoot && path.startsWith(`${folderRoot}/`)
    ? path.slice(folderRoot.length + 1)
    : path;
}
function mimeFor(file: File): ImportInput["media"][number]["contentType"] {
  const extension = file.name.split(".").pop()?.toLowerCase();
  switch (extension) {
    case "mp3":
      return "audio/mpeg";
    case "wav":
      return "audio/wav";
    case "m4a":
      return "audio/mp4";
    case "png":
      return "image/png";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "webp":
      return "image/webp";
    default:
      return mediaSchema.shape.contentType.parse(file.type);
  }
}
function base64(bytes: Uint8Array): string {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}
export async function importFiles(files: File[]): Promise<void> {
  if (files.length === 0) return;
  update({ import: { kind: "reading" }, notice: { kind: "none" } });
  try {
    const input: ImportInput = { files: [], media: [] };
    const firstPath = files[0]?.webkitRelativePath ?? "";
    const folderRoot = firstPath.includes("/")
      ? (firstPath.split("/")[0] ?? "")
      : "";
    for (const file of files) {
      if (file.name.startsWith(".")) continue;
      const path = filePath(file, folderRoot);
      if (/\.md$/i.test(file.name))
        input.files.push({ path, content: await file.text() });
      else if (/\.(mp3|wav|m4a|png|jpe?g|webp)$/i.test(file.name)) {
        if (file.size > 4_000_000)
          throw new api.ApiFailure("request-too-large", [path], 413);
        input.media.push({
          path,
          contentType: mimeFor(file),
          base64: base64(new Uint8Array(await file.arrayBuffer())),
        });
      }
    }
    await preparePreview(input);
  } catch (error) {
    update({ import: { kind: "choose" } });
    report(error);
  }
}
async function preparePreview(input: ImportInput): Promise<void> {
  const preview = await api.previewImport(input);
  update({ page: "import", import: { kind: "preview", input, preview } });
}
export async function exampleDeck(): Promise<void> {
  update({
    page: "import",
    import: { kind: "reading" },
    notice: { kind: "none" },
  });
  try {
    const response = await fetch("/examples/everyday-japanese.md");
    if (!response.ok) throw new Error("Example missing");
    const input: ImportInput = {
      files: [{ path: "everyday-japanese.md", content: await response.text() }],
      media: [],
    };
    for (const name of [
      "station-ja",
      "station-en",
      "water-ja",
      "water-en",
      "time-ja",
      "time-en",
    ]) {
      const response = await fetch(`/examples/media/${name}.mp3`);
      if (!response.ok) throw new Error("Example audio missing");
      input.media.push({
        path: `media/${name}.mp3`,
        contentType: "audio/mpeg",
        base64: base64(new Uint8Array(await response.arrayBuffer())),
      });
    }
    await preparePreview(input);
  } catch (error) {
    update({ import: { kind: "choose" } });
    report(error);
  }
}
export function cancelImport(): void {
  update({ import: { kind: "choose" } });
}
export async function applyPreparedImport(): Promise<void> {
  if (state.import.kind !== "preview") return;
  const prepared = state.import;
  update({
    import: {
      kind: "applying",
      input: prepared.input,
      preview: prepared.preview,
    },
  });
  try {
    const value = await api.applyImport(
      prepared.input,
      prepared.preview.contentRevision,
    );
    acceptSnapshot(value);
    update({ import: { kind: "choose" }, page: "study" });
    await loadStudy();
  } catch (error) {
    update({
      import: {
        kind: "preview",
        input: prepared.input,
        preview: prepared.preview,
      },
    });
    report(error);
  }
}
export async function rePreview(): Promise<void> {
  if (state.import.kind === "preview") await preparePreview(state.import.input);
}

function revokeDownload(url: string): void {
  URL.revokeObjectURL(url);
}
function download(value: Backup): void {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `hadimar-${new Date(value.exportedAt).toISOString().slice(0, 10)}.json`;
  link.click();
  window.setTimeout(revokeDownload.bind(null, url), 5000);
}
export async function exportCollection(): Promise<void> {
  if (state.operation !== "idle") return;
  update({ operation: "export" });
  try {
    download(await api.exportBackup());
  } finally {
    update({ operation: "idle" });
  }
}
export async function readBackup(file: File): Promise<void> {
  if (file.size > 12_000_000)
    throw new api.ApiFailure("request-too-large", [], 413);
  let raw: unknown;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    throw new api.ApiFailure("invalid-backup", [], 400);
  }
  const backup = backupSchema.safeParse(raw);
  if (!backup.success) throw new api.ApiFailure("invalid-backup", [], 400);
  update({ backup: { kind: "ready", value: backup.data } });
}
export function cancelRestore(): void {
  update({ backup: { kind: "none" } });
}
export async function restoreCollection(): Promise<void> {
  if (state.backup.kind !== "ready" || state.operation !== "idle") return;
  const backup = state.backup.value;
  update({ operation: "restore" });
  stopAudio();
  try {
    const value = await api.restoreBackup(backup, snapshot().revision);
    acceptSnapshot(value);
    update({
      backup: { kind: "none" },
      notice: { kind: "message", key: "restoreDone" },
    });
    await loadStudy();
  } finally {
    update({ operation: "idle" });
  }
}

export function stopAudio(): void {
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  audioGeneration++;
  if (audioElement) {
    audioElement.pause();
    audioElement.removeEventListener("ended", audioEnded);
    audioElement = null;
  }
  if (audioUrl) {
    URL.revokeObjectURL(audioUrl);
    audioUrl = null;
  }
  if (state.audio.kind !== "idle") update({ audio: { kind: "idle" } });
}
function audioEnded(): void {
  stopAudio();
}
export async function playAudio(id: string): Promise<void> {
  if (state.audio.kind !== "idle" && state.audio.id === id) {
    stopAudio();
    return;
  }
  stopAudio();
  const generation = audioGeneration;
  update({ audio: { kind: "loading", id } });
  try {
    const response = await fetch(`${api.apiUrl}/api/media/${id}`, {
      credentials: "include",
    });
    if (!response.ok) throw new Error("Audio unavailable");
    const blob = await response.blob();
    if (generation !== audioGeneration) return;
    audioUrl = URL.createObjectURL(blob);
    audioElement = new Audio(audioUrl);
    audioElement.playbackRate = state.speed;
    audioElement.addEventListener("ended", audioEnded);
    await audioElement.play();
    if (generation === audioGeneration)
      update({ audio: { kind: "playing", id } });
  } catch {
    if (generation === audioGeneration) {
      stopAudio();
      throw new api.ApiFailure("audio-failed", [], 0);
    }
  }
}
export function toggleSpeed(): void {
  const speed = state.speed === 1 ? 0.75 : 1;
  if (audioElement) audioElement.playbackRate = speed;
  update({ speed });
}

export async function action(name: string, value: string): Promise<void> {
  switch (name) {
    case "study":
    case "library":
    case "import":
    case "stats":
      await navigate(name);
      return;
    case "study-stats":
      await loadStats();
      return;
    case "initialize":
      await initialize();
      return;
    case "load-study":
      await loadStudy();
      return;
    case "answer-mode":
      selectAnswerMode(value);
      return;
    case "choose-answer":
      return chooseAnswer(value);
    case "check":
      await check();
      return;
    case "study-card":
      await openCard(value);
      return;
    case "speak-prompt":
    case "speak-answer":
    case "test-audio":
      speak(name);
      return;
    case "reset-progress":
      await resetProgress();
      return;
    case "favorite":
      await toggleFavorite();
      return;
    case "shuffle":
      update({ shuffle: !state.shuffle });
      await loadStudy();
      return;
    case "skip":
      skipCard();
      return;
    case "reveal":
      reveal();
      return;
    case "rating":
      if (chooseRating(value)) await continueStudy();
      return;
    case "retry-save":
      await continueStudy();
      return;
    case "reading":
      toggleReading();
      return;
    case "audio":
      await playAudio(value);
      return;
    case "speed":
      toggleSpeed();
      return;
    case "locale":
      await updateLocale(value);
      return;
    case "theme":
      await updateTheme(value);
      return;
    case "dismiss":
      dismiss();
      return;
    case "reload-card":
      await reloadCard();
      return;
    case "retry-check":
      await retryCheck();
      return;
    case "example":
      await exampleDeck();
      return;
    case "apply-import":
      await applyPreparedImport();
      return;
    case "preview-import":
      await rePreview();
      return;
    case "cancel-import":
      cancelImport();
      return;
    case "clear-filters":
      update({ search: "", showArchived: false, visibleCards: 50 });
      await selectDeck("");
      break;
    case "archived":
      toggleArchived();
      return;
    case "more-cards":
      update({ visibleCards: state.visibleCards + 50 });
      return;
    case "history":
      await showHistory(operationCardId(value));
      return;
    case "close-history":
      closeHistory();
      return;
    case "export":
      await exportCollection();
      return;
    case "restore":
      await restoreCollection();
      return;
    case "cancel-restore":
      cancelRestore();
      return;
    default:
      return;
  }
}
function operationCardId(value: string): CardId {
  const card = snapshot().cards.find(matchesCard.bind(null, value));
  if (!card) throw new Error("Missing card");
  return card.id;
}

export function pageFromLocation(): void {
  const page = new URL(window.location.href).searchParams.get("page");
  if (page === "library" || page === "stats" || page === "import")
    update({ page });
}

export function selectAnswerMode(value: string): void {
  if (state.study.kind === "checking" || state.study.kind === "saving") return;
  const answerMode = answerFormatSchema.parse(value);
  update({ answerMode });
  if (state.study.kind === "question") changeAnswer("");
}
export async function chooseAnswer(answer: string): Promise<void> {
  if (state.study.kind !== "question" || state.answerMode !== "choice") return;
  const options = answerChoices(
    state.study.question.item.card,
    snapshot().cards,
    state.study.question.item.progress.version,
  );
  if (options.kind !== "available" || !options.answers.includes(answer)) return;
  changeAnswer(answer);
  await check();
}

export async function selectCategory(value: string): Promise<void> {
  if (state.study.kind === "saving" || state.study.kind === "checking") return;
  update({ category: value || null, visibleCards: 50 });
  if (state.page === "study") await loadStudy();
}
async function toggleFavorite(): Promise<void> {
  const question = currentQuestion(state.study);
  if (!question || state.operation !== "idle") return;
  const current = snapshot().settings;
  const favorites = new Set(current.favoriteCardIds);
  if (favorites.has(question.item.card.id))
    favorites.delete(question.item.card.id);
  else favorites.add(question.item.card.id);
  await persistSettings({
    version: current.version,
    locale: current.locale,
    themeId: current.themeId,
    timezone: current.timezone,
    dailyNewLimit: current.dailyNewLimit,
    favoriteCardIds: Array.from(favorites),
  });
  if (state.notice.kind === "message") dismiss();
}
function skipCard(): void {
  if (state.study.kind !== "question" && state.study.kind !== "feedback")
    return;
  if (state.pendingReview.kind !== "none") return;
  stopAudio();
  clearStorage("hadimar-draft-v1");
  clearStorage("hadimar-attempt-v1");
  const queue = state.queue.slice();
  queue.splice(state.completed, 1);
  const next = queue[state.completed];
  update({
    queue,
    sessionTotal: queue.length,
    study: next
      ? { kind: "question", question: questionFor(next) }
      : { kind: "complete" },
  });
  requestAnimationFrame(focusAnswer);
}

async function openCard(value: string): Promise<void> {
  const id = cardIdSchema.parse(value);
  const item = await api.request(
    `/cards/study?card=${encodeURIComponent(id)}`,
    studyItemSchema,
  );
  stopAudio();
  update({
    page: "study",
    selectedDeck: item.card.deckId,
    category: null,
    queue: [item],
    sessionTotal: 1,
    completed: 0,
    study: { kind: "question", question: questionFor(item) },
  });
  requestAnimationFrame(focusAnswer);
}
function speak(action: "test-audio" | "speak-prompt" | "speak-answer"): void {
  if (!("speechSynthesis" in window)) {
    report(new api.ApiFailure("audio-failed", [], 0));
    return;
  }
  let text = "こんにちは";
  let language = "ja";
  if (action !== "test-audio") {
    const question = currentQuestion(state.study);
    if (!question) return;
    const card = question.item.card;
    if (action === "speak-answer") {
      text = answerContent(card).reference;
      language = card.answerLanguage;
    } else {
      text = card.front;
      language = card.promptLanguage;
    }
  }
  stopAudio();
  const utterance = new SpeechSynthesisUtterance(text.replace(/[*_#]/g, ""));
  const locales: Record<string, string> = {
    ja: "ja-JP",
    fr: "fr-FR",
    en: "en-US",
  };
  utterance.lang = locales[language] ?? language;
  utterance.rate = state.speed;
  window.speechSynthesis.speak(utterance);
}
async function resetProgress(): Promise<void> {
  if (
    state.operation !== "idle" ||
    !window.confirm(copy(locale(), "resetWarning"))
  )
    return;
  update({ operation: "restore" });
  try {
    await api.request(
      "/progress/reset",
      z.object({ reset: z.literal(true) }),
      "POST",
      { expectedRevision: snapshot().revision },
    );
    clearStorage("hadimar-review-v1");
    clearStorage("hadimar-draft-v1");
    clearStorage("hadimar-attempt-v1");
    update({ pendingReview: { kind: "none" } });
    await refresh();
    await loadStudy();
  } finally {
    update({ operation: "idle" });
  }
}
