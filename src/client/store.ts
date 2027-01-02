import {
  cardVoice,
  japaneseAnswerReading,
  japaneseAudioPath,
  japaneseReading,
  japaneseVoiceSchema,
  promptText,
  type JapaneseVoice,
  wordReading,
} from "../domain/japanese-audio";
import { answerAttempt, answerChoices } from "../domain/answer-choices";
import { answerContent, wordGlosses } from "../domain/card-content";
import { categories, deckCollection } from "../domain/categories";
import { cardGrammar } from "../domain/grammar";
import { z } from "zod";
import {
  assertNever,
  attemptInputSchema,
  backupSchema,
  deckIdSchema,
  cardIdSchema,
  localeSchema,
  mediaSchema,
  newOperationId,
  type Outcome,
  ratingSchema,
  studyModeSchema,
  studyItemSchema,
  reviewInputSchema,
  speakingInputSchema,
  themeIdSchema,
  chartAccentIdSchema,
  type AnswerAttempt,
  type AssessmentCorrection,
  type AttemptInput,
  type Backup,
  type Card,
  type CardId,
  type DeckId,
  type Deck,
  type ImportInput,
  type ImportPreview,
  type Locale,
  type Progress,
  type ProgressReport,
  type RecallRating,
  type ReviewInput,
  type Settings,
  type Snapshot,
  type StudyItem,
  type StudyMode,
  type StudyResponse,
} from "../domain/model";
import { previewProgress } from "../domain/scheduler";
import { speakingCue } from "../domain/speaking";
import { toast } from "sonner";
import { newVersionReady } from "./app-version";
import { copy } from "./copy";
import { chartColorsFor, themeFor } from "../domain/themes";
import * as api from "./api";
import { startRecorder, type VoiceRecorder } from "./recorder";

const answerFormatSchema = z.enum(["reveal", "typed", "choice"]);
const studyOptionsSchema = z.object({
  selectedDeck: deckIdSchema.nullable(),
  category: z.string().trim().min(1).nullable(),
  studyMode: studyModeSchema,
  shuffle: z.boolean(),
});
// The speeds from slowest to fastest. A step moves to the neighbour.
export const playbackSpeeds = [0.7, 0.8, 0.9, 1, 1.1] as const;
export const playbackSpeedSchema = z.literal(playbackSpeeds);
type PlaybackSpeed = z.infer<typeof playbackSpeedSchema>;
// An older saved speed, such as 0.6, 0.75, 1.25 or 1.5, becomes the
// nearest speed in the list.
function normalizeSavedSpeed(value: unknown): unknown {
  if (typeof value !== "number") return value;
  let nearest: number = playbackSpeeds[0];
  for (const speed of playbackSpeeds)
    if (Math.abs(speed - value) < Math.abs(nearest - value)) nearest = speed;
  return nearest;
}
// Preferences saved before the answer voice existed use the card voice for
// answers too.
function withAnswerVoice(value: unknown): unknown {
  if (typeof value !== "object" || value === null || "answerVoice" in value)
    return value;
  const voice = "japaneseVoice" in value ? value.japaneseVoice : undefined;
  return { ...value, answerVoice: voice };
}
const studyPreferencesSchema = z.preprocess(
  withAnswerVoice,
  studyOptionsSchema.extend({
    answerMode: answerFormatSchema,
    // The voice of Japanese prompts, and of answers.
    japaneseVoice: japaneseVoiceSchema.default("Aoede"),
    answerVoice: japaneseVoiceSchema.default("Aoede"),
    pronounceNewCards: z.boolean().default(true),
    // Off in a place where the learner cannot speak, such as a train.
    canSpeak: z.boolean().default(true),
    speed: z.preprocess(normalizeSavedSpeed, playbackSpeedSchema),
  }),
);
type StudyPreferences = z.infer<typeof studyPreferencesSchema>;
// The trash lists the archived cards of every deck.
const pageSchema = z.enum(["study", "library", "stats", "lessons", "trash"]);
type Page = z.infer<typeof pageSchema>;
// A tab keeps its own page, deck and study view. The study session is shared.
// Each tab keeps its page, deck and study mode. A tab saved before study
// modes were per tab opens on Today.
const tabSchema = z.strictObject({
  id: z.string().min(1).max(80),
  page: pageSchema,
  libraryDeck: deckIdSchema.nullable(),
  studying: z.boolean(),
  studyMode: studyModeSchema.default("scheduled"),
});
export type Tab = z.infer<typeof tabSchema>;
const savedTabsSchema = z.strictObject({
  tabs: z.array(tabSchema).min(1).max(12),
  active: z.string(),
});
export const maximumTabs = 12;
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
};
export type StudyState =
  | { kind: "loading" }
  | { kind: "empty" }
  | { kind: "failed" }
  | { kind: "question"; question: Question }
  | { kind: "feedback"; feedback: Feedback };
type ImportState =
  | { kind: "choose" }
  | { kind: "reading" }
  | { kind: "preview"; input: ImportInput; preview: ImportPreview }
  | { kind: "applying"; input: ImportInput; preview: ImportPreview };
// The learner's voice belongs to one question. It is gone with the question.
type Voice =
  | { kind: "idle" }
  | { kind: "starting" | "recording"; item: StudyItem }
  | { kind: "ready"; item: StudyItem; url: string };
type Notice =
  | { kind: "none" }
  | { kind: "error"; code: string; details: string[] }
  | {
      kind: "message";
      key:
        | "preferencesSaved"
        | "restoreDone"
        | "syncedChanges"
        | "noPracticeCards"
        | "continuingAllWords"
        | "continuingPractice";
    };
export interface AppState extends StudyPreferences {
  collection: Remote<Snapshot>;
  page: Page;
  // The Today page shows the session summary until the learner starts it.
  studying: boolean;
  // The deck open in the library. Null shows every collection.
  libraryDeck: DeckId | null;
  // page, studying and libraryDeck always mirror the active tab.
  tabs: Tab[];
  activeTab: string;
  queue: StudyItem[];
  sessionTotal: number;
  completed: number;
  dueCount: number;
  newCount: number;
  study: StudyState;
  import: ImportState;
  importOpen: boolean;
  // The lesson whose grammar shows, and the point that it opens at.
  grammar: { deckId: DeckId; title: string | null } | null;
  notice: Notice;
  connection: "synced" | "syncing" | "offline" | "signedOut";
  search: string;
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
  // The Progress page's deck filter, and the report for that deck. The last
  // report stays visible while the next one loads.
  progressDeck: DeckId | null;
  progress: Remote<{ deck: DeckId | null; report: ProgressReport }>;
  backup: { kind: "none" } | { kind: "ready"; value: Backup };
  operation: "idle" | "settings" | "export" | "restore";
  audio:
    | { kind: "idle" }
    | { kind: "loading"; id: string }
    | { kind: "playing"; id: string };
  voice: Voice;
  sidebar: Sidebar;
}
// The sidebar width and its collapsed state belong to this device.
export const sidebarWidths = { min: 200, initial: 280, max: 420 } as const;
const sidebarSchema = z.strictObject({
  width: z.number().int().min(sidebarWidths.min).max(sidebarWidths.max),
  collapsed: z.boolean(),
});
export type Sidebar = z.infer<typeof sidebarSchema>;
const firstTab = newTab();
let state: AppState = {
  collection: { kind: "loading" },
  page: "study",
  studying: false,
  libraryDeck: null,
  tabs: [firstTab],
  activeTab: firstTab.id,
  selectedDeck: null,
  studyMode: "scheduled",
  answerMode: "reveal",
  category: null,
  shuffle: false,
  queue: [],
  sessionTotal: 0,
  completed: 0,
  dueCount: 0,
  newCount: 0,
  study: { kind: "loading" },
  import: { kind: "choose" },
  importOpen: false,
  grammar: null,
  notice: { kind: "none" },
  connection: "syncing",
  search: "",
  visibleCards: 50,
  history: { kind: "closed" },
  stats: { kind: "loading" },
  progressDeck: null,
  progress: { kind: "loading" },
  backup: { kind: "none" },
  operation: "idle",
  audio: { kind: "idle" },
  voice: { kind: "idle" },
  sidebar: { width: sidebarWidths.initial, collapsed: false },
  speed: 1,
  japaneseVoice: "Aoede",
  answerVoice: "Aoede",
  pronounceNewCards: true,
  canSpeak: true,
};
const listeners = new Set<() => void>();
let audioElement: HTMLAudioElement | null = null;
let audioUrl: string | null = null;
// Chrome can drop the end event of an utterance that nothing references.
let speech: SpeechSynthesisUtterance | null = null;
let audioGeneration = 0;
let recorder: VoiceRecorder | null = null;
let voiceGeneration = 0;
let refreshing = false;
let studyGeneration = 0;
// Cards skipped in this session stay out of the batches that continue it.
let skippedCards = new Set<CardId>();
let statsGeneration = 0;
let progressGeneration = 0;
let displayLocale: Locale = "en";
const displayPreferencesSchema = z.strictObject({
  locale: localeSchema,
  themeId: themeIdSchema,
  chartAccentId: chartAccentIdSchema.nullable().default(null),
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
  const next = { ...state, ...patch };
  const routed =
    patch.page !== undefined ||
    patch.libraryDeck !== undefined ||
    patch.studying !== undefined ||
    patch.studyMode !== undefined;
  if (routed && patch.tabs === undefined)
    next.tabs = next.tabs.map(followActiveTab.bind(null, next));
  if (
    (patch.page !== undefined || patch.libraryDeck !== undefined) &&
    window.location.pathname !== pagePath(next)
  ) {
    window.history.pushState(null, "", pagePath(next));
  }
  if (next.tabs !== state.tabs || next.activeTab !== state.activeTab)
    writeStorage("hadimar-tabs-v1", {
      tabs: next.tabs,
      active: next.activeTab,
    });
  state = next;
  listeners.forEach(notify);
}
function newTab(studyMode: StudyMode = "scheduled"): Tab {
  return {
    id: crypto.randomUUID(),
    page: "study",
    libraryDeck: null,
    studying: false,
    studyMode,
  };
}
function followActiveTab(value: AppState, tab: Tab): Tab {
  if (tab.id !== value.activeTab) return tab;
  return {
    id: tab.id,
    page: value.page,
    libraryDeck: value.libraryDeck,
    studying: value.studying,
    studyMode: value.studyMode,
  };
}
function matchesTab(id: string, tab: Tab): boolean {
  return tab.id === id;
}
function otherTab(id: string, tab: Tab): boolean {
  return tab.id !== id;
}
// A speaking session does not wait for the learner. It starts from Today.
function restingTab(tab: Tab): Tab {
  return { ...tab, studying: false, studyMode: restingMode(tab.studyMode) };
}
function restingMode(mode: StudyMode): StudyMode {
  return mode === "speak" ? "scheduled" : mode;
}
// Reopen this device's tabs. The address bar decides the active tab's page.
export function restoreSidebar(): void {
  const saved = sidebarSchema.safeParse(readStorage("hadimar-sidebar-v1"));
  if (saved.success) update({ sidebar: saved.data });
}
export function sidebarWidth(width: number): number {
  return Math.round(
    Math.min(sidebarWidths.max, Math.max(sidebarWidths.min, width)),
  );
}
export function setSidebar(patch: Partial<Sidebar>): void {
  const sidebar = { ...state.sidebar, ...patch };
  sidebar.width = sidebarWidth(sidebar.width);
  writeStorage("hadimar-sidebar-v1", sidebar);
  update({ sidebar });
}
export function restoreTabs(): void {
  const saved = savedTabsSchema.safeParse(readStorage("hadimar-tabs-v1"));
  if (!saved.success) return;
  const tabs = saved.data.tabs.map(restingTab);
  const active = tabs.find(matchesTab.bind(null, saved.data.active)) ?? tabs[0];
  if (!active) return;
  update({ tabs, activeTab: active.id });
}
function showTab(tabs: Tab[], tab: Tab): void {
  stopAudio();
  const modeChanged = tab.studyMode !== state.studyMode;
  update({
    tabs,
    activeTab: tab.id,
    page: tab.page,
    libraryDeck: tab.libraryDeck,
    studying: tab.studying,
    studyMode: tab.studyMode,
    search: "",
    visibleCards: 50,
    history: { kind: "closed" },
    notice: { kind: "none" },
  });
  requestAnimationFrame(focusPage);
  void loadPageData(tab.page);
  // The study queue follows the tab's mode.
  if (modeChanged) {
    persistStudyPreferences();
    void loadStudy().catch(report);
  }
}
function openTab(studyMode: StudyMode = "scheduled"): void {
  if (state.tabs.length >= maximumTabs) return;
  const tab = newTab(studyMode);
  showTab([...state.tabs, tab], tab);
}
function selectTab(id: string): void {
  const tab = state.tabs.find(matchesTab.bind(null, id));
  if (tab && tab.id !== state.activeTab) showTab(state.tabs, tab);
}
function closeTab(id: string): void {
  const index = state.tabs.findIndex(matchesTab.bind(null, id));
  if (index < 0) return;
  const tabs = state.tabs.filter(otherTab.bind(null, id));
  const fallback = newTab();
  if (tabs.length === 0) return showTab([fallback], fallback);
  if (id !== state.activeTab) return update({ tabs });
  const next = tabs[Math.min(index, tabs.length - 1)] ?? fallback;
  showTab(tabs, next);
}
// Cmd-click, Ctrl-click or middle-click opens a page in a new tab.
export async function openInNewTab(name: string, value: string) {
  if (state.tabs.length >= maximumTabs) return action(name, value);
  openTab();
  await action(name, value);
}
export function locale(): Locale {
  return state.collection.kind === "ready"
    ? state.collection.value.settings.locale
    : displayLocale;
}
// Only a learner on the list may add decks or restore a backup. Another
// learner sees how to ask for it.
function importAllowed(): boolean {
  if (state.collection.kind !== "ready" || state.collection.value.canImport)
    return true;
  toast(copy(displayLocale, "importNotAllowed"), { duration: 10000 });
  return false;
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
  const theme = themeFor(value.themeId);
  const colors = {
    ...theme.colors,
    ...chartColorsFor(theme, value.chartAccentId),
  };
  for (const [key, color] of Object.entries(colors))
    document.documentElement.style.setProperty(`--${key}`, color);
  document.documentElement.style.colorScheme = theme.appearance;
  document.documentElement.dataset.theme = theme.id;
  // The static lesson pages have a light and a dark look, and read this.
  writeStorage("hadimar-appearance-v1", theme.appearance);
}
function acceptSnapshot(value: Snapshot): void {
  const display = {
    locale: value.settings.locale,
    themeId: value.settings.themeId,
    chartAccentId: value.settings.chartAccentId,
  };
  applyDisplayPreferences(display);
  writeStorage("hadimar-display-v1", display);
  update({ collection: { kind: "ready", value } });
  connected();
}
// An expired sign-in and a lost network look the same to a request, but only
// the learner can repair the first one.
const signInToast = "sign-in";
function connected(): void {
  toast.dismiss(signInToast);
  if (state.connection !== "synced") update({ connection: "synced" });
}
async function connectionLost(): Promise<void> {
  if (state.connection !== "signedOut") update({ connection: "offline" });
  if (await api.signInExpired()) {
    // A toast that the learner closed does not come back at each retry.
    if (state.connection !== "signedOut") askToSignIn();
    update({ connection: "signedOut" });
  } else if (state.connection === "signedOut") {
    toast.dismiss(signInToast);
    update({ connection: "offline" });
  }
}
// The page load goes through the login page and comes back. The outbox stays on
// this device, so no answer is lost.
function askToSignIn(): void {
  toast(copy(displayLocale, "signInExpired"), {
    id: signInToast,
    duration: Infinity,
    closeButton: true,
    action: { label: copy(displayLocale, "signIn"), onClick: reloadApp },
  });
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
function persistStudyPreferences(): void {
  const preferences: StudyPreferences = {
    selectedDeck: state.selectedDeck,
    category: state.category,
    studyMode: restingMode(state.studyMode),
    shuffle: state.shuffle,
    answerMode: state.answerMode,
    speed: state.speed,
    japaneseVoice: state.japaneseVoice,
    answerVoice: state.answerVoice,
    pronounceNewCards: state.pronounceNewCards,
    canSpeak: state.canSpeak,
  };
  writeStorage("hadimar-study-preferences-v1", preferences);
}

function restoreStudyPreferences(collection: Snapshot): void {
  const cached = studyPreferencesSchema.safeParse(
    readStorage("hadimar-study-preferences-v1"),
  );
  if (!cached.success) return;
  const preferences = cached.data;
  let selectedDeck: DeckId | null = null;
  for (const deck of collection.decks) {
    if (deck.id === preferences.selectedDeck) selectedDeck = deck.id;
  }
  const availableCategories = categories(
    collection.cards,
    collection.decks,
    selectedDeck,
  );
  const category =
    preferences.category !== null &&
    availableCategories.includes(preferences.category)
      ? preferences.category
      : null;
  update({
    selectedDeck,
    category,
    studyMode: preferences.studyMode,
    shuffle: preferences.shuffle,
    answerMode: preferences.answerMode,
    speed: preferences.speed,
    japaneseVoice: preferences.japaneseVoice,
    answerVoice: preferences.answerVoice,
    pronounceNewCards: preferences.pronounceNewCards,
    canSpeak: preferences.canSpeak,
  });
  persistStudyPreferences();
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
  afterCardResize(scrollToAnswer);
}
// The card frame eases to the height of its new content. The page can scroll
// to that content only when the frame has its full height.
function afterCardResize(run: () => void): void {
  const frame = document.querySelector<HTMLElement>(".review-resize");
  if (!frame || getComputedStyle(frame).transitionDuration === "0s") {
    requestAnimationFrame(run);
    return;
  }
  const done = new AbortController();
  const finish = finishCardResize.bind(null, frame, done, run);
  frame.addEventListener("transitionend", finish, { signal: done.signal });
  // A frame that keeps its height sends no transitionend.
  window.setTimeout(finish, 400);
}
function finishCardResize(
  frame: HTMLElement,
  done: AbortController,
  run: () => void,
  event?: Event,
): void {
  if (done.signal.aborted || (event && event.target !== frame)) return;
  done.abort();
  run();
}
// The ratings stick to the bottom edge, so on a short screen the answer can
// start below them. Scroll the least distance that shows the answer above the
// ratings, and keep its top in view.
function scrollToAnswer(): void {
  const answer = document.querySelector(".feedback");
  const ratings = document.querySelector(".rating-footer");
  if (!answer || !ratings) return;
  const box = answer.getBoundingClientRect();
  const visibleBottom =
    window.innerHeight - ratings.getBoundingClientRect().height;
  const distance = Math.min(box.bottom - visibleBottom, box.top - 16);
  if (distance <= 0) return;
  window.scrollBy({
    top: distance,
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
  });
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
  // A queue that loads behind Today or a dialog leaves the focus where it is.
  if (state.studying && state.page === "study")
    requestAnimationFrame(focusAnswer);
  pronounceNewCard();
}
function continuationDecks(): DeckId[] {
  const data = snapshot();
  const collection = deckCollection(data.decks, data.cards, state.selectedDeck);
  const candidates = new Set<DeckId>();
  if (collection) {
    const current = collection.decks.findIndex(matchesDeckSelection);
    for (let offset = 1; offset <= collection.decks.length; offset++) {
      const deck =
        collection.decks[(current + offset) % collection.decks.length];
      if (deck) candidates.add(deck.id);
    }
  }
  for (const card of data.cards) {
    if (card.status === "active") candidates.add(card.deckId);
  }
  return [...candidates];
}

export async function loadStudy(
  scope: "current" | "continue" = "current",
): Promise<void> {
  const generation = ++studyGeneration;
  if (scope === "current") skippedCards = new Set();
  stopAudio();
  update({ study: { kind: "loading" }, notice: { kind: "none" } });
  try {
    const requests: z.infer<typeof studyOptionsSchema>[] = [];
    if (scope === "continue") {
      const decks = continuationDecks();
      const modes = ["scheduled", "all"] as const;
      for (const studyMode of modes) {
        for (const selectedDeck of decks) {
          requests.push({
            selectedDeck,
            studyMode,
            category: null,
            shuffle: state.shuffle,
          });
        }
      }
    }
    if (requests.length === 0) {
      requests.push({
        selectedDeck: state.selectedDeck,
        studyMode: state.studyMode,
        category: state.category,
        shuffle: state.shuffle,
      });
    }
    for (const request of requests) {
      const response = await api.getStudy(
        request.selectedDeck,
        request.studyMode,
        {
          category: request.category,
          shuffle: request.shuffle,
        },
      );
      if (generation !== studyGeneration) return;
      const queue = {
        ...response,
        items: response.items.filter(notSkipped),
      };
      if (queue.items.length === 0 && request !== requests[requests.length - 1])
        continue;
      update({
        selectedDeck: request.selectedDeck,
        studyMode: request.studyMode,
        category: request.category,
        visibleCards: 50,
      });
      persistStudyPreferences();
      applyQueue(queue);
      if (scope === "continue") {
        if (queue.items.length === 0) {
          update({ notice: { kind: "message", key: "noPracticeCards" } });
        } else if (request.studyMode === "all") {
          update({ notice: { kind: "message", key: "continuingAllWords" } });
        } else {
          update({ notice: { kind: "message", key: "continuingPractice" } });
        }
      }
      break;
    }
    await loadStats();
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
    restoreStudyPreferences(value);
    restoreOutbox();
    await flushOutbox();
    await loadStudy();
    if (state.page === "stats") await navigate("stats");
  } catch (error) {
    update({ collection: { kind: "failed" } });
    report(error);
    await connectionLost();
  }
}
export async function refresh(): Promise<void> {
  if (refreshing || state.collection.kind !== "ready") return;
  // Unsent answers and ratings go first. The outbox refreshes when it is
  // empty, so the server snapshot never hides a local review.
  if (outbox.length > 0) return flushOutbox();
  refreshing = true;
  try {
    const next = await api.syncSnapshot(state.collection.value.revision);
    if (next) acceptSnapshot(next);
    else connected();
    if (state.page === "study" || state.page === "stats") await loadStats();
    // The report is larger. It reloads only when the collection changed.
    if (next && state.page === "stats") await loadProgress();
  } catch {
    await connectionLost();
  } finally {
    refreshing = false;
  }
}
function refreshVisible(): void {
  if (document.visibilityState !== "visible") return;
  void refresh();
  void offerNewVersion();
}
// The learner chooses when to reload, so a review is never interrupted.
async function offerNewVersion(): Promise<void> {
  if (!(await newVersionReady())) return;
  toast(copy(displayLocale, "newVersion"), {
    id: "new-version",
    duration: Infinity,
    closeButton: true,
    action: {
      label: copy(displayLocale, "reload"),
      onClick: reloadApp,
    },
  });
}
function reloadApp(): void {
  window.location.reload();
}
export function startSync(): void {
  window.addEventListener("popstate", restoreRoute);
  window.addEventListener("focus", refreshVisible);
  window.addEventListener("online", refreshVisible);
  document.addEventListener("visibilitychange", refreshVisible);
  window.setInterval(refreshVisible, 15000);
}

export function currentQuestion(study: StudyState): Question | null {
  switch (study.kind) {
    case "question":
      return study.question;
    case "feedback":
      return study.feedback;
    case "loading":
    case "empty":
    case "failed":
      return null;
    default:
      return assertNever(study);
  }
}
// How the card asks. A conversation card asks the learner to speak. If they
// cannot speak now, it asks like the other cards.
export type AnswerFormat = AppState["answerMode"] | "speak";
export function answerFormat(value: AppState): AnswerFormat {
  const card = currentQuestion(value.study)?.item.card;
  return card &&
    (value.studyMode === "speak" || (value.canSpeak && speakingCue(card)))
    ? "speak"
    : value.answerMode;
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
    // The collection does not hold the speaking schedules.
    (!question.item.speaking &&
      progress?.version !== question.item.progress.version)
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
      },
    },
  });
  requestAnimationFrame(focusFeedback);
  pronounceAnswer();
}
export function reveal(): void {
  if (state.study.kind === "question")
    showFeedback(state.study.question, null, "revealed");
}
export function check(): void {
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
  const input: AttemptInput = {
    answerMode:
      state.answerMode === "choice" &&
      answerChoices(
        question.item.card,
        snapshot().cards,
        snapshot().decks,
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
  // The server makes the same attempt, so show the result at once and save
  // the attempt in the background.
  enqueue({ kind: "attempt", input });
  showFeedback(question, answerAttempt(question.item.card, input), "typed");
}
export function chooseRating(value: string): boolean {
  const rating = ratingSchema.parse(value);
  if (state.study.kind !== "feedback") return false;
  const old = state.study.feedback;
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
        rating,
      },
    },
  });
  return true;
}
function reviewFields(feedback: Feedback, rating: RecallRating) {
  return {
    id: feedback.reviewId,
    cardId: feedback.item.card.id,
    rating,
    expectedVersion: feedback.item.progress.version,
    contentRevision: feedback.item.card.contentRevision,
  };
}
function buildReview(feedback: Feedback, rating: RecallRating): ReviewInput {
  if (feedback.attempt?.evaluation.kind === "classified")
    return reviewInputSchema.parse({
      kind: "evaluated",
      ...reviewFields(feedback, rating),
      attemptId: feedback.attempt.id,
      assessment: feedback.attempt.evaluation.outcome,
      correction: correctionFor(feedback.attempt.evaluation.outcome, rating),
    });
  return reviewInputSchema.parse({
    kind: "self-rated",
    ...reviewFields(feedback, rating),
  });
}
// A rating above Again after a wrong answer says that the learner disputes
// the answer key. History keeps the correction and the key's outcome apart.
function correctionFor(
  outcome: Outcome,
  rating: RecallRating,
): AssessmentCorrection {
  if (outcome !== "incorrect" && outcome !== "partially_correct")
    return { kind: "none" };
  if (rating === "again") return { kind: "none" };
  return {
    kind: "corrected",
    outcome: rating === "hard" ? "minor_issue" : "correct",
  };
}
export function effectiveOutcome(feedback: Feedback) {
  return feedback.attempt?.evaluation.kind === "classified"
    ? feedback.attempt.evaluation.outcome
    : null;
}
// The next card shows at once. The review joins the outbox, and this device
// applies its new schedule now, so the counts stay right until the server
// confirms it.
export async function continueStudy(): Promise<void> {
  if (
    state.study.kind !== "feedback" ||
    state.study.feedback.rating === null ||
    isStale(state.study.feedback)
  )
    return;
  const feedback = state.study.feedback;
  const rating = state.study.feedback.rating;
  const after = feedback.item.previews[rating];
  if (feedback.item.speaking)
    enqueue({
      kind: "speaking",
      input: speakingInputSchema.parse(reviewFields(feedback, rating)),
    });
  else {
    enqueue({ kind: "review", input: buildReview(feedback, rating) });
    applyReviewLocally(after);
  }
  if (state.studyMode === "speak" && rating === "again")
    sayAgain(feedback.item, after);
  clearStorage("hadimar-draft-v1");
  stopAudio();
  const completed = state.completed + 1;
  update({ completed, notice: { kind: "none" } });
  await showNext(state.queue[completed]);
}
// A sentence that failed comes back at the end of the speaking session.
function sayAgain(item: StudyItem, progress: Progress): void {
  const again = {
    ...item,
    progress,
    previews: previewProgress(progress, Date.now()),
  };
  const queue = [...state.queue, again];
  update({ queue, sessionTotal: queue.length });
}
async function showNext(next: StudyItem | undefined): Promise<void> {
  if (!next) {
    // The next batch comes from the server, so it waits for the saves.
    await flushOutbox();
    if (state.studyMode !== "speak") return loadStudy("continue");
    // A speaking session has an end: it is ten minutes of hard work.
    toast.success(copy(displayLocale, "speakDone"));
    return stopStudying();
  }
  update({ study: { kind: "question", question: questionFor(next) } });
  requestAnimationFrame(focusAnswer);
  pronounceNewCard();
}
// Skip moves to the next card. The skipped card keeps its schedule, and an
// answer already checked stays in its history.
async function skipCard(): Promise<void> {
  if (state.study.kind !== "question" && state.study.kind !== "feedback")
    return;
  const card =
    state.study.kind === "question"
      ? state.study.question.item.card
      : state.study.feedback.item.card;
  skippedCards.add(card.id);
  clearStorage("hadimar-draft-v1");
  stopAudio();
  const queue = state.queue.filter(notSkipped);
  update({ queue, sessionTotal: queue.length, notice: { kind: "none" } });
  await showNext(queue[state.completed]);
}
function notSkipped(item: StudyResponse["items"][number]): boolean {
  return !skippedCards.has(item.card.id);
}
function applyReviewLocally(after: Progress): void {
  if (state.collection.kind !== "ready") return;
  const value = state.collection.value;
  update({
    collection: {
      kind: "ready",
      value: {
        ...value,
        progress: value.progress.map(replaceProgress.bind(null, after)),
      },
    },
  });
}
function replaceProgress(after: Progress, entry: Progress): Progress {
  return entry.cardId === after.cardId ? after : entry;
}

// ---------- Outbox ----------
// Answers and ratings save in the background, in order. The study screen does
// not wait for them. The outbox is stored on this device, so a closed tab
// sends the rest when the app opens again.
const outboxSchema = z.array(
  z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("attempt"), input: attemptInputSchema }),
    z.strictObject({ kind: z.literal("review"), input: reviewInputSchema }),
    z.strictObject({
      kind: z.literal("speaking"),
      input: speakingInputSchema,
    }),
  ]),
);
type Outbox = z.infer<typeof outboxSchema>;
let outbox: Outbox = [];
let flushing: Promise<void> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryDelay = 1000;
function enqueue(operation: Outbox[number]): void {
  outbox = [...outbox, operation];
  writeStorage("hadimar-outbox-v1", outbox);
  if (state.connection === "synced") update({ connection: "syncing" });
  void flushOutbox();
}
function restoreOutbox(): void {
  const saved = outboxSchema.safeParse(readStorage("hadimar-outbox-v1"));
  outbox = saved.success ? saved.data : [];
  // An older version kept one unsaved review under its own key.
  const legacy = reviewInputSchema.safeParse(readStorage("hadimar-review-v1"));
  if (legacy.success)
    outbox = [...outbox, { kind: "review", input: legacy.data }];
  clearStorage("hadimar-review-v1");
  writeStorage("hadimar-outbox-v1", outbox);
}
export function flushOutbox(): Promise<void> {
  flushing ??= sendOutbox().finally(clearFlushing);
  return flushing;
}
function clearFlushing(): void {
  flushing = null;
}
async function sendOutbox(): Promise<void> {
  if (retryTimer !== null) clearTimeout(retryTimer);
  retryTimer = null;
  let sent = false;
  while (outbox[0]) {
    const operation = outbox[0];
    try {
      await send(operation);
    } catch (error) {
      if (!rejected(error)) {
        // The network or the sign-in failed. Keep the outbox and try later.
        retryTimer = setTimeout(retryOutbox, retryDelay);
        retryDelay = Math.min(retryDelay * 2, 30_000);
        await connectionLost();
        return;
      }
      // The server refused it, for example because the card changed on
      // another device. Sending it again cannot help.
      toast.error(copy(displayLocale, "saveRejected"));
    }
    outbox = outbox.slice(1);
    writeStorage("hadimar-outbox-v1", outbox);
    sent = true;
  }
  retryDelay = 1000;
  if (sent) await refresh();
  else if (state.connection === "syncing") connected();
}
function send(operation: Outbox[number]): Promise<unknown> {
  switch (operation.kind) {
    case "attempt":
      return api.checkAnswer(operation.input);
    case "review":
      return api.saveReview(operation.input);
    case "speaking":
      return api.saveSpeaking(operation.input);
    default:
      return assertNever(operation);
  }
}
function retryOutbox(): void {
  retryTimer = null;
  void flushOutbox();
}
function rejected(error: unknown): boolean {
  return (
    error instanceof api.ApiFailure &&
    [400, 404, 409, 422].includes(error.status)
  );
}
export function outboxSize(): number {
  return outbox.length;
}
export async function reloadCard(): Promise<void> {
  const question = currentQuestion(state.study);
  if (!question) return;
  persistDraft(question);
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
    toast(copy(displayLocale, "syncedChanges"));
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
  main?.focus({ preventScroll: true });
}

export async function navigate(page: Page): Promise<void> {
  stopAudio();
  update({
    page,
    history: { kind: "closed" },
    notice: { kind: "none" },
    ...(page === "library" || page === "trash" ? { libraryDeck: null } : {}),
    ...(page === "trash" ? { search: "", visibleCards: 50 } : {}),
  });
  requestAnimationFrame(focusPage);
  await loadPageData(page);
}
// Today and Progress use the stats. Progress also loads its report.
async function loadPageData(page: Page): Promise<void> {
  if (page === "study") await loadStats();
  if (page === "stats") await Promise.all([loadStats(), loadProgress()]);
}
export function startStudying(): void {
  if (state.studying) return;
  update({ studying: true });
  requestAnimationFrame(focusAnswer);
  pronounceNewCard();
}
async function stopStudying(): Promise<void> {
  stopAudio();
  // Today shows the normal session again after the Speak mode.
  const studyMode = restingMode(state.studyMode);
  const changed = studyMode !== state.studyMode;
  update({ studying: false, studyMode, notice: { kind: "none" } });
  requestAnimationFrame(focusPage);
  if (changed) await loadStudy();
}
// The Speak mode takes its items from every deck, so the deck and the category
// of the normal session stay as they are.
async function startSpeaking(): Promise<void> {
  await navigate("study");
  update({ studyMode: "speak", studying: false });
  await loadStudy();
  if (state.studyMode !== "speak") return;
  if (state.study.kind === "question") return startStudying();
  if (state.study.kind !== "empty") return;
  toast(copy(displayLocale, "nothingToSpeak"));
  await stopStudying();
}
const speakingToast = "speaking";
// Without speech, a speaking session ends, also in the other tabs.
export async function setCanSpeak(canSpeak: boolean): Promise<void> {
  const session = state.studyMode === "speak";
  stopAudio();
  update({ canSpeak, tabs: canSpeak ? state.tabs : state.tabs.map(quietTab) });
  persistStudyPreferences();
  // The message that speech is off is no longer true.
  if (canSpeak) toast.dismiss(speakingToast);
  else if (session) await stopStudying();
}
function quietTab(tab: Tab): Tab {
  return tab.studyMode === "speak" ? restingTab(tab) : tab;
}
// The card that asks for speech can turn speech off. The message has the way
// back.
async function stopSpeaking(): Promise<void> {
  toast(copy(displayLocale, "speakingOff"), {
    id: speakingToast,
    action: {
      label: copy(displayLocale, "turnOn"),
      onClick: () => void setCanSpeak(true).catch(report),
    },
  });
  await setCanSpeak(false);
  if (state.studying) requestAnimationFrame(focusAnswer);
}
// Today practices the schedule. New cards practices unseen cards only.
async function openStudyMode(mode: "scheduled" | "new"): Promise<void> {
  const changed =
    mode === "new"
      ? state.studyMode !== "new"
      : state.studyMode === "new" || state.studyMode === "speak";
  await navigate("study");
  if (!changed) return;
  update({ studyMode: mode, studying: false });
  persistStudyPreferences();
  await loadStudy();
}
async function openDeck(value: string): Promise<void> {
  stopAudio();
  update({
    page: "library",
    libraryDeck: value ? deckIdSchema.parse(value) : null,
    search: "",
    visibleCards: 50,
    history: { kind: "closed" },
    notice: { kind: "none" },
  });
  requestAnimationFrame(focusPage);
}
// A lesson from Today starts in a fixed mode: "scheduled" learns and reviews
// it, and "hard" practises its cards rated Terrible or Hard.
async function studyLesson(id: DeckId, mode: StudyMode): Promise<void> {
  if (state.studyMode !== mode) update({ studyMode: mode });
  await studyDeck(id);
}
export async function studyDeck(id: DeckId | null): Promise<void> {
  await selectStudyScope(id, null);
  await navigate("study");
  startStudying();
}
// Moves the speed one step slower (-1) or faster (1), and stops at the ends.
export function stepSpeed(direction: -1 | 1): void {
  const next = playbackSpeeds[playbackSpeeds.indexOf(state.speed) + direction];
  if (next !== undefined) setPlaybackSpeed(next);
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
export async function loadProgress(): Promise<void> {
  const generation = ++progressGeneration;
  const deck = state.progressDeck;
  try {
    const report = await api.getProgress(deck);
    if (generation === progressGeneration)
      update({ progress: { kind: "ready", value: { deck, report } } });
  } catch {
    if (generation === progressGeneration)
      update({ progress: { kind: "failed" } });
  }
}
export function selectProgressDeck(value: string): void {
  const deck = value ? deckIdSchema.parse(value) : null;
  if (deck === state.progressDeck) return;
  update({ progressDeck: deck });
  void loadProgress();
}

export async function applyStudyOptions(form: FormData): Promise<void> {
  const options = studyOptionsSchema.parse({
    selectedDeck: form.get("deck") || null,
    category: form.get("category") || null,
    studyMode: form.get("study-mode"),
    shuffle: form.get("shuffle") === "on",
  });
  update({
    selectedDeck: options.selectedDeck,
    category: options.category,
    studyMode: options.studyMode,
    shuffle: options.shuffle,
    visibleCards: 50,
  });
  persistStudyPreferences();
  await loadStudy();
}
function matchesDeckSelection(deck: Deck): boolean {
  return deck.id === state.selectedDeck;
}

export async function selectStudyScope(
  deckId: DeckId | null,
  category: string | null,
): Promise<void> {
  update({
    selectedDeck: deckId,
    category,
    studyMode: restingMode(state.studyMode),
    visibleCards: 50,
  });
  persistStudyPreferences();
  await loadStudy();
}
export function changeSearch(value: string): void {
  update({ search: value, visibleCards: 50 });
}
export async function showHistory(id: CardId): Promise<void> {
  update({ history: { kind: "loading", cardId: id } });
  const value = await api.request(`/cards/${id}/history`, api.historySchema);
  update({ history: { kind: "ready", cardId: id, value } });
  requestAnimationFrame(focusHistory);
}
function focusHistory(): void {
  document.getElementById("history-panel")?.focus({ preventScroll: true });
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
  await persistSettings({
    ...snapshot().settings,
    locale: localeSchema.parse(value),
  });
}
export async function updateTheme(value: string): Promise<void> {
  await persistSettings({
    ...snapshot().settings,
    themeId: themeIdSchema.parse(value),
  });
}
export async function updateChartAccent(value: string): Promise<void> {
  await persistSettings({
    ...snapshot().settings,
    chartAccentId: chartAccentIdSchema.parse(value),
  });
}
export async function persistSettings(settings: Settings): Promise<void> {
  if (state.operation !== "idle") return;
  update({ operation: "settings" });
  try {
    await api.saveSettings(settings);
    await refresh();
    // A short confirmation is a toast, not a notice in the page.
    toast.success(copy(displayLocale, "preferencesSaved"));
  } catch (error) {
    report(error);
    await refresh();
  } finally {
    update({ operation: "idle" });
  }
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
  update({ importOpen: true, import: { kind: "preview", input, preview } });
}
export async function exampleDeck(): Promise<void> {
  update({
    importOpen: true,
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
    update({
      import: { kind: "choose" },
      importOpen: false,
      page: "study",
      studying: false,
    });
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
    update({ backup: { kind: "none" } });
    toast.success(copy(displayLocale, "restoreDone"));
    await loadStudy();
  } finally {
    update({ operation: "idle" });
  }
}

// A recording takes one sound, so the microphone goes off before any audio.
export function stopAudio(): void {
  void endVoice();
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  speech = null;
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
// ---------- The learner's voice ----------
export const voiceId = "my-voice";
const longestVoice = 60_000;
export function currentVoice(value: AppState): Voice {
  const item = currentQuestion(value.study)?.item;
  return value.voice.kind !== "idle" && value.voice.item === item
    ? value.voice
    : { kind: "idle" };
}
async function toggleVoice(): Promise<void> {
  if (state.voice.kind === "recording") return endVoice();
  const item = currentQuestion(state.study)?.item;
  if (!item || state.voice.kind === "starting") return;
  stopAudio();
  if (state.voice.kind === "ready") URL.revokeObjectURL(state.voice.url);
  const generation = ++voiceGeneration;
  update({ voice: { kind: "starting", item } });
  try {
    const started = await startRecorder();
    // The learner went on while the browser asked for the microphone.
    if (generation !== voiceGeneration) {
      void started.stop();
      return;
    }
    recorder = started;
    update({ voice: { kind: "recording", item } });
    window.setTimeout(endVoice, longestVoice, generation);
  } catch {
    if (generation === voiceGeneration) update({ voice: { kind: "idle" } });
    toast(copy(displayLocale, "microphoneOff"), { id: "microphone" });
  }
}
async function endVoice(generation = voiceGeneration): Promise<void> {
  const voice = state.voice;
  if (generation !== voiceGeneration) return;
  if (voice.kind === "starting") {
    voiceGeneration++;
    update({ voice: { kind: "idle" } });
  }
  if (voice.kind !== "recording" || !recorder) return;
  const stopped = recorder.stop();
  recorder = null;
  voiceGeneration++;
  update({ voice: { kind: "idle" } });
  const next = voiceGeneration;
  const blob = await stopped;
  if (
    next !== voiceGeneration ||
    currentQuestion(state.study)?.item !== voice.item
  )
    return;
  update({
    voice: {
      kind: "ready",
      item: voice.item,
      url: URL.createObjectURL(blob),
    },
  });
}
async function playVoice(): Promise<void> {
  const voice = currentVoice(state);
  if (voice.kind === "ready") await playRecording(voiceId, voice.url, false, 1);
}

function audioEnded(): void {
  stopAudio();
}
export async function playAudio(id: string, automatic = false): Promise<void> {
  await playRecording(id, `${api.apiUrl}/api/media/${id}`, automatic);
}
// A second press on a button that plays stops its audio.
function stopsAudio(id: string): boolean {
  if (state.audio.kind === "idle" || state.audio.id !== id) return false;
  stopAudio();
  return true;
}

async function playRecording(
  id: string,
  url: string | Promise<string>,
  automatic = false,
  speed: number = state.speed,
): Promise<void> {
  if (stopsAudio(id)) return;
  stopAudio();
  const generation = audioGeneration;
  update({ audio: { kind: "loading", id } });
  try {
    const resolvedUrl = await url;
    if (generation !== audioGeneration) return;
    const blob = await api.loadRecording(resolvedUrl);
    if (generation !== audioGeneration) return;
    audioUrl = URL.createObjectURL(blob);
    audioElement = new Audio(audioUrl);
    audioElement.preservesPitch = true;
    audioElement.playbackRate = speed;
    audioElement.addEventListener("ended", audioEnded);
    await audioElement.play();
    if (generation === audioGeneration)
      update({ audio: { kind: "playing", id } });
  } catch (error) {
    if (generation === audioGeneration) {
      stopAudio();
      if (
        automatic &&
        error instanceof DOMException &&
        error.name === "NotAllowedError"
      )
        return;
      if (!(error instanceof api.ApiFailure))
        throw new api.ApiFailure("audio-failed", [], 0);
      if (error.code !== "connection-failed") throw error;
      await recordingUnreachable();
    }
  }
}
// The recording exists, so the device voice does not replace it.
async function recordingUnreachable(): Promise<void> {
  await connectionLost();
  if (state.connection === "signedOut") askToSignIn();
  else
    toast(copy(displayLocale, "recordingUnreachable"), {
      id: "recording-unreachable",
    });
}
export function setPlaybackSpeed(speed: PlaybackSpeed): void {
  if (audioElement) audioElement.playbackRate = speed;
  update({ speed });
  persistStudyPreferences();
}

export async function action(name: string, value: string): Promise<void> {
  switch (name) {
    case "japanese-voice":
      stopAudio();
      update({ japaneseVoice: japaneseVoiceSchema.parse(value) });
      persistStudyPreferences();
      return;
    case "answer-voice":
      stopAudio();
      update({ answerVoice: japaneseVoiceSchema.parse(value) });
      persistStudyPreferences();
      return;
    case "study":
      await openStudyMode("scheduled");
      return;
    case "new-cards":
      await openStudyMode("new");
      return;
    case "library":
    case "stats":
    case "lessons":
    case "trash":
      await navigate(name);
      return;
    case "open-deck":
      await openDeck(value);
      return;
    case "toggle-sidebar":
      setSidebar({ collapsed: !state.sidebar.collapsed });
      return;
    case "study-deck":
      await studyDeck(value ? deckIdSchema.parse(value) : null);
      return;
    case "study-lesson":
      await studyLesson(deckIdSchema.parse(value), "scheduled");
      return;
    case "practice-lesson":
      await studyLesson(deckIdSchema.parse(value), "hard");
      return;
    case "start-study":
      startStudying();
      return;
    case "new-tab":
      // A new tab opens on New cards. Today stays in the sidebar.
      openTab("new");
      return;
    case "select-tab":
      selectTab(value);
      return;
    case "close-tab":
      closeTab(value);
      return;
    case "end-study":
      await stopStudying();
      return;
    case "speak":
      await startSpeaking();
      return;
    case "stop-speaking":
      await stopSpeaking();
      return;
    case "record":
      await toggleVoice();
      return;
    case "play-voice":
      await playVoice();
      return;
    case "speed-down":
      stepSpeed(-1);
      return;
    case "speed-up":
      stepSpeed(1);
      return;
    case "import":
      if (importAllowed()) update({ importOpen: true });
      return;
    case "close-import":
      if (state.import.kind === "reading" || state.import.kind === "applying")
        return;
      update({ importOpen: false, import: { kind: "choose" } });
      return;
    case "grammar":
      update({ grammar: { deckId: deckIdSchema.parse(value), title: null } });
      return;
    case "card-grammar":
      openCardGrammar();
      return;
    case "close-grammar":
      stopAudio();
      update({ grammar: null });
      return;
    case "study-stats":
      await loadStats();
      return;
    case "initialize":
      await initialize();
      return;
    case "continue-practice":
      await loadStudy("continue");
      startStudying();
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
      check();
      return;
    case "study-card":
      await openCard(value);
      return;
    case "speak-prompt":
      await speakPrompt();
      return;
    case "test-audio":
      await testVoice(
        value === "answer" ? state.answerVoice : state.japaneseVoice,
      );
      return;
    case "speak-answer":
      await speakAnswer();
      return;
    case "speak-example":
      await speakExample(value);
      return;
    case "speak-word":
      await speakWord(Number(value));
      return;
    case "reset-progress":
      await resetProgress();
      return;
    case "favorite":
      await toggleFavorite();
      return;
    case "reveal":
      reveal();
      return;
    case "skip":
      await skipCard();
      return;
    case "rating":
      if (chooseRating(value)) await continueStudy();
      return;
    case "reading":
      toggleReading();
      return;
    case "audio":
      await playAudio(value);
      return;
    case "locale":
      await updateLocale(value);
      return;
    case "theme":
      await updateTheme(value);
      return;
    case "chart-accent":
      await updateChartAccent(value);
      return;
    case "dismiss":
      dismiss();
      return;
    case "reload-card":
      await reloadCard();
      return;
    case "example":
      if (importAllowed()) await exampleDeck();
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
      update({ search: "", visibleCards: 50 });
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
      if (importAllowed()) await restoreCollection();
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

function pagePath(value: Pick<AppState, "page" | "libraryDeck">): string {
  switch (value.page) {
    case "study":
      return "/study";
    case "library":
      return value.libraryDeck
        ? `/decks/${encodeURIComponent(value.libraryDeck)}`
        : "/decks";
    case "stats":
      return "/progress";
    case "lessons":
      return "/lessons";
    case "trash":
      return "/trash";
    default:
      return assertNever(value.page);
  }
}

function routeAtPath(path: string): Pick<AppState, "page" | "libraryDeck"> {
  if (path === "/progress") return { page: "stats", libraryDeck: null };
  // The server sends the app for an unknown lesson page, so the list opens.
  if (path === "/lessons" || path.startsWith("/lessons/"))
    return { page: "lessons", libraryDeck: null };
  if (path === "/trash") return { page: "trash", libraryDeck: null };
  if (path === "/decks" || path === "/decks/import")
    return { page: "library", libraryDeck: null };
  const deck = /^\/decks\/([^/]+)$/.exec(path)?.[1];
  if (deck) {
    const id = deckIdSchema.safeParse(decodeURIComponent(deck));
    return { page: "library", libraryDeck: id.success ? id.data : null };
  }
  return { page: "study", libraryDeck: null };
}

export function pageFromLocation(): void {
  const requestedPath = window.location.pathname.replace(/\/$/, "");
  const route = routeAtPath(requestedPath);
  const path = pagePath(route);
  if (window.location.pathname !== path)
    window.history.replaceState(null, "", path);
  update({
    ...route,
    importOpen: requestedPath === "/decks/import",
    grammar: null,
    history: { kind: "closed" },
    notice: { kind: "none" },
  });
  requestAnimationFrame(focusPage);
}

function restoreRoute(): void {
  stopAudio();
  pageFromLocation();
  if (state.collection.kind === "ready") void loadPageData(state.page);
}

export function selectAnswerMode(value: string): void {
  const answerMode = answerFormatSchema.parse(value);
  update({ answerMode });
  persistStudyPreferences();
  if (state.study.kind === "question") changeAnswer("");
}
export function chooseAnswer(answer: string): void {
  if (state.study.kind !== "question" || state.answerMode !== "choice") return;
  const options = answerChoices(
    state.study.question.item.card,
    snapshot().cards,
    snapshot().decks,
    state.study.question.item.progress.version,
  );
  if (options.kind !== "available" || !options.answers.includes(answer)) return;
  changeAnswer(answer);
  check();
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
    ...current,
    favoriteCardIds: Array.from(favorites),
  });
  if (state.notice.kind === "message") dismiss();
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
    studying: true,
    selectedDeck: item.card.deckId,
    studyMode: restingMode(state.studyMode),
    category: null,
    queue: [item],
    sessionTotal: 1,
    completed: 0,
    study: { kind: "question", question: questionFor(item) },
  });
  persistStudyPreferences();
  requestAnimationFrame(focusAnswer);
  pronounceNewCard();
}
export function setPronounceNewCards(enabled: boolean): void {
  update({ pronounceNewCards: enabled });
  persistStudyPreferences();
  if (!enabled) stopAudio();
}

function pronounceNewCard(): void {
  if (
    !state.pronounceNewCards ||
    !state.studying ||
    state.page !== "study" ||
    state.study.kind !== "question" ||
    saysKnownSentence()
  )
    return;
  void speakPrompt(true).catch(report);
}
// A Japanese answer plays once when the feedback appears. It replaces the
// prompt audio. The same setting controls the prompt and the answer.
function pronounceAnswer(): void {
  if (!state.pronounceNewCards || !state.studying || state.page !== "study")
    return;
  const speak = saysKnownSentence() ? speakPrompt : speakAnswer;
  void speak(true).catch(report);
}
// The Japanese of a known sentence is the answer in the Speak mode, so it
// plays only after the learner said it.
function saysKnownSentence(): boolean {
  const card = currentQuestion(state.study)?.item.card;
  return (
    card !== undefined && answerFormat(state) === "speak" && !speakingCue(card)
  );
}

// Settings plays a greeting in the chosen voice.
async function testVoice(voice: JapaneseVoice): Promise<void> {
  await speakJapanese(`japanese-test-${voice}`, "こんにちは", voice);
}
async function speakPrompt(automatic = false): Promise<void> {
  const question = currentQuestion(state.study);
  if (question) await speakCardPrompt(question.item.card, automatic);
}
// An example on the grammar sheet is the prompt of another card.
async function speakExample(cardId: string): Promise<void> {
  const card = snapshot().cards.find((item) => item.id === cardId);
  if (card) await speakCardPrompt(card, false);
}
function openCardGrammar(): void {
  const card = currentQuestion(state.study)?.item.card;
  const point = card ? cardGrammar(snapshot().decks, card) : null;
  if (card && point)
    update({ grammar: { deckId: card.deckId, title: point.title } });
}
async function speakCardPrompt(card: Card, automatic: boolean): Promise<void> {
  if (await playCardRecording(card, card.promptLanguage, automatic)) return;
  const id = promptSpeechId(card);
  if (card.promptLanguage !== "ja") {
    speakText(id, card.front, card.promptLanguage === "fr" ? "fr-FR" : "en-US");
    return;
  }
  let reading: string;
  try {
    reading = japaneseReading(card);
  } catch {
    // A Japanese prompt without a reading, such as a long test question
    // with kanji, uses the device voice.
    speakText(id, promptText(card.front), "ja-JP");
    return;
  }
  await speakJapanese(id, reading, promptVoice(card), automatic);
}
// A word chunk plays in the voice of its line: the answer or the prompt.
async function speakWord(index: number): Promise<void> {
  const question = currentQuestion(state.study);
  if (!question) return;
  const card = question.item.card;
  const word = wordGlosses(card)[index];
  if (!word) return;
  await speakJapanese(
    wordSpeechId(card, index),
    wordReading(word),
    card.answerLanguage === "ja" ? state.answerVoice : promptVoice(card),
  );
}
// The chunk's button shows this ID while the chunk plays.
export function wordSpeechId(card: Card, index: number): string {
  return `word-${card.id}-${index}`;
}
// A card with a Voice line keeps that voice. In a conversation, the two people
// have different voices. Other cards use the settings.
function promptVoice(card: Card): JapaneseVoice {
  const voice = cardVoice(card);
  if (voice) return voice;
  if (speakingCue(card))
    return state.answerVoice === "Aoede" ? "Charon" : "Aoede";
  return state.japaneseVoice;
}
// The play button shows this ID for a cached recording and for the device
// voice.
export function promptSpeechId(card: Card): string {
  return `japanese-${card.id}-${promptVoice(card)}`;
}
// Japanese text plays its cached Chirp recording. If none exists, the device's
// Japanese voice reads the fallback text. No other fault uses that voice.
async function speakJapanese(
  id: string,
  reading: string,
  voice: JapaneseVoice,
  automatic = false,
  fallback = reading,
): Promise<void> {
  try {
    await playRecording(id, japaneseAudioPath(reading, voice), automatic);
  } catch (error) {
    if (
      !(error instanceof api.ApiFailure) ||
      error.code !== "recording-missing"
    )
      throw error;
    speakText(id, fallback, "ja-JP");
  }
}
// The answer button shows this ID while the answer plays.
export function answerSpeechId(card: Card): string {
  return `answer-${card.id}`;
}
// A Japanese answer plays its own recording, or else its cached Chirp
// recording.
async function speakAnswer(automatic = false): Promise<void> {
  if (state.study.kind !== "feedback") return;
  const card = state.study.feedback.item.card;
  if (card.answerLanguage !== "ja") return;
  if (await playCardRecording(card, card.answerLanguage, automatic)) return;
  await speakJapanese(
    answerSpeechId(card),
    japaneseAnswerReading(card),
    state.answerVoice,
    automatic,
    answerContent(card).reference,
  );
}
// A card plays its own recording in a language when it has one.
async function playCardRecording(
  card: Card,
  language: Card["promptLanguage"],
  automatic: boolean,
): Promise<boolean> {
  for (const recording of card.recordings) {
    if (recording.language !== language) continue;
    await playAudio(recording.mediaId, automatic);
    return true;
  }
  return false;
}
// The audio state shows the speech until it ends, so its button shows it.
function speakText(id: string, text: string, lang: string): void {
  if (stopsAudio(id)) return;
  if (!("speechSynthesis" in window))
    throw new api.ApiFailure("audio-failed", [], 0);
  stopAudio();
  const generation = audioGeneration;
  speech = new SpeechSynthesisUtterance(text.replace(/[*_#]/g, ""));
  speech.lang = lang;
  speech.rate = state.speed;
  speech.addEventListener("end", speechEnded.bind(null, generation));
  speech.addEventListener("error", speechEnded.bind(null, generation));
  update({ audio: { kind: "playing", id } });
  window.speechSynthesis.speak(speech);
}
function speechEnded(generation: number): void {
  if (generation === audioGeneration) stopAudio();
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
    clearStorage("hadimar-draft-v1");
    await refresh();
    await loadStudy();
  } finally {
    update({ operation: "idle" });
  }
}
