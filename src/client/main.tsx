import { cardCategory, categories, deckScope } from "../domain/categories";
import { answerChoices } from "../domain/answer-choices";
import {
  useSyncExternalStore,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ArrowRight,
  Star,
  Shuffle,
  ArrowUpRight,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Cloud,
  Download,
  FileText,
  FolderOpen,
  LoaderCircle,
  Pause,
  Search,
  Settings2,
  Sprout,
  SunMoon,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import {
  assertNever,
  ratings,
  type Card,
  type AnswerAttempt,
  type Deck,
  type RecallRating,
  type Recording,
  type Review,
} from "../domain/model";
import { themes } from "../domain/themes";
import { answerContent } from "../domain/card-content";
import { apiUrl } from "./api";
import { copy, errorText, languageName, type CopyKey } from "./copy";
import * as store from "./store";
import "./styles.css";
import {
  Drawer,
  DrawerTrigger,
  DrawerContent,
  DrawerClose,
  DrawerTitle,
} from "./ui/drawer";
import { WordDrawers } from "./word-drawers";
import { StudyProgress } from "./study-progress";
import { DeckSearch, openDeckSearch } from "./deck-search";
import { cardAnnotation, rehypeFurigana } from "./furigana";

function t(key: CopyKey): string {
  return copy(store.locale(), key);
}
function handleClick(event: MouseEvent<HTMLElement>): void {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest<HTMLButtonElement>("button[data-action]");
  if (!button || button.disabled) return;
  void store
    .action(button.dataset.action ?? "", button.dataset.value ?? "")
    .catch(store.report);
}
function handleChange(event: { target: EventTarget }): void {
  const target = event.target;
  if (target instanceof HTMLTextAreaElement && target.name === "answer") {
    target.setCustomValidity("");
    store.changeAnswer(target.value);
  }
  if (target instanceof HTMLInputElement && target.name === "search")
    store.changeSearch(target.value);
  if (target instanceof HTMLSelectElement && target.name === "deck")
    void store.selectDeck(target.value).catch(store.report);
  if (target instanceof HTMLSelectElement && target.name === "category")
    void store.selectCategory(target.value).catch(store.report);
  if (target instanceof HTMLSelectElement && target.name === "study-mode")
    void store.selectStudyMode(target.value).catch(store.report);
  if (target instanceof HTMLSelectElement && target.name === "assessment")
    store.correctAssessment(target.value);
  if (target instanceof HTMLInputElement && target.files) {
    if (target.name === "import-files")
      void store.importFiles(Array.from(target.files)).catch(store.report);
    const file = target.files.item(0);
    if (target.name === "backup-file" && file)
      void store.readBackup(file).catch(store.report);
    target.value = "";
  }
}
function handleSubmit(event: FormEvent<HTMLElement>): void {
  event.preventDefault();
  if (
    event.target instanceof HTMLFormElement &&
    event.target.name === "preferences"
  )
    void store.submitPreferences(event.target).catch(store.report);
}
function handleKeyDown(event: KeyboardEvent<HTMLElement>): void {
  if (
    event.target instanceof HTMLTextAreaElement &&
    event.target.name === "answer" &&
    event.key === "Enter" &&
    !event.shiftKey &&
    !event.nativeEvent.isComposing
  ) {
    event.preventDefault();
    void store.check().catch(store.report);
  }
}
type ButtonProps = {
  action: string;
  children: ReactNode;
  value?: string;
  className?: string;
  disabled?: boolean;
  label?: string;
  pressed?: boolean;
  title?: string;
};
function Button(props: ButtonProps) {
  return (
    <button
      type="button"
      data-action={props.action}
      data-value={props.value}
      className={props.className}
      disabled={props.disabled}
      aria-label={props.label}
      aria-pressed={props.pressed}
      title={props.title}
    >
      {props.children}
    </button>
  );
}
function IconButton(props: ButtonProps) {
  return (
    <Button {...props} className={`icon-button ${props.className ?? ""}`} />
  );
}
function PageHeading(props: { title: string; children?: ReactNode }) {
  return (
    <div className="page-heading">
      <div>
        <h1>{props.title}</h1>
      </div>
      {props.children}
    </div>
  );
}
function App() {
  const state = useSyncExternalStore(store.subscribe, store.getState);
  return (
    <div
      className="app"
      onClick={handleClick}
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
    >
      <a className="skip-link" href="#main">
        {state.collection.kind === "ready" &&
        state.collection.value.settings.locale === "fr"
          ? "Aller au contenu"
          : "Skip to content"}
      </a>
      <Header state={state} />
      <DeckSearch state={state} />
      <div className="workspace">
        <main id="main" tabIndex={-1}>
          <Notice state={state} />
          {state.collection.kind === "loading" ? (
            <div className="empty">
              <LoaderCircle className="spin" />
              <p>{t("loading")}</p>
            </div>
          ) : state.collection.kind === "failed" ? (
            <div className="empty">
              <Cloud />
              <h1>{t("offline")}</h1>
              <Button action="initialize" className="primary">
                {t("retry")}
              </Button>
              <a href={`${apiUrl}/api/health`} target="_blank" rel="noreferrer">
                Cloudflare Access <ArrowUpRight size={14} />
              </a>
            </div>
          ) : (
            <Page state={state} />
          )}
        </main>
      </div>
    </div>
  );
}
function Header(props: { state: store.AppState }) {
  return (
    <header className="header">
      <div className="header-start">
        <span className="brand" aria-label="Hadimar">
          hadimar<span className="brand-dot">·</span>
        </span>
        <nav
          aria-label={
            store.locale() === "fr"
              ? "Navigation principale"
              : "Main navigation"
          }
        >
          <Button action="study" pressed={props.state.page === "study"}>
            {t("study")}
          </Button>
          <Button
            action="library"
            pressed={
              props.state.page === "library" || props.state.page === "import"
            }
          >
            {t("library")}
          </Button>
          <Button action="stats" pressed={props.state.page === "stats"}>
            {t("stats")}
          </Button>
          {props.state.collection.kind === "ready" && (
            <Drawer swipeDirection="right">
              <DrawerTrigger
                className="icon-button"
                data-action="settings"
                aria-label={t("settings")}
              >
                <Settings2 size={19} />
              </DrawerTrigger>
              <DrawerContent>
                <header className="learning-drawer-header">
                  <DrawerTitle>{t("settingsTitle")}</DrawerTitle>
                  <DrawerClose
                    className="drawer-close"
                    aria-label={store.locale() === "fr" ? "Fermer" : "Close"}
                  >
                    <X size={20} />
                  </DrawerClose>
                </header>
                <div className="learning-drawer-body settings-drawer">
                  <Notice state={props.state} />
                  <Settings state={props.state} />
                </div>
              </DrawerContent>
            </Drawer>
          )}
        </nav>
      </div>
      <button
        type="button"
        className="deck-search-trigger"
        onClick={openDeckSearch}
        aria-label={t("findDecks")}
        aria-keyshortcuts="Meta+K Control+K"
        title={`${t("findDecks")} (⌘K / Ctrl+K)`}
        disabled={props.state.collection.kind !== "ready"}
      >
        <Search size={18} aria-hidden="true" />
        <span>{t("searchDecks")}</span>
        <kbd aria-hidden="true">⌘K</kbd>
      </button>

      {props.state.collection.kind === "ready" &&
        (props.state.page === "study" || props.state.page === "library") && (
          <div className="nav-filters">
            <DeckPicker state={props.state} />
            <CategoryPicker state={props.state} />
            {props.state.page === "study" && (
              <StudyModePicker state={props.state} />
            )}
          </div>
        )}
    </header>
  );
}
function deckOption(deck: Deck) {
  return (
    <option key={deck.id} value={deck.id}>
      {deck.parent.kind === "child" ? "↳ " : ""}
      {deck.title}
    </option>
  );
}
function StudyModePicker(props: { state: store.AppState }) {
  const state = props.state;
  return (
    <div className="study-mode-picker">
      <label className="sr-only" htmlFor="study-mode">
        {t("studyMode")}
      </label>
      <div className="select-control">
        <select
          id="study-mode"
          name="study-mode"
          value={state.studyMode}
          onChange={handleChange}
          aria-describedby="study-mode-help"
          title={`${t(studyModeHelp(state.studyMode))} ${t("modeScheduling")}`}
          disabled={
            state.study.kind === "checking" || state.study.kind === "saving"
          }
        >
          <option value="scheduled">{t("modeScheduled")}</option>
          <option value="all">{t("modeAll")}</option>
          <option value="hard">{t("modeHard")}</option>
          <option value="new">{t("modeNew")}</option>
          <option value="favorites">{t("modeFavorites")}</option>
        </select>
        <ChevronDown size={16} aria-hidden="true" />
      </div>
      <p id="study-mode-help" className="sr-only">
        {t(studyModeHelp(state.studyMode))} {t("modeScheduling")}
      </p>
    </div>
  );
}
function studyModeHelp(mode: store.AppState["studyMode"]): CopyKey {
  switch (mode) {
    case "scheduled":
      return "modeScheduledHelp";
    case "all":
      return "modeAllHelp";
    case "hard":
      return "modeHardHelp";
    case "new":
      return "modeNewHelp";
    case "favorites":
      return "modeFavoritesHelp";
  }
}
function DeckPicker(props: { state: store.AppState }) {
  const state = props.state;
  const decks =
    state.collection.kind === "ready" ? state.collection.value.decks : [];
  return (
    <div className="deck-picker">
      <label className="sr-only" htmlFor="deck">
        {t("deck")}
      </label>
      <div className="select-control">
        <select
          onChange={handleChange}
          id="deck"
          name="deck"
          value={state.selectedDeck ?? ""}
          disabled={
            state.study.kind === "saving" || state.study.kind === "checking"
          }
        >
          <option value="">{t("allDecks")}</option>
          {decks.map(deckOption)}
        </select>
        <ChevronDown size={16} aria-hidden="true" />
      </div>
    </div>
  );
}
function Notice(props: { state: store.AppState }) {
  const notice = props.state.notice;
  if (notice.kind === "none") return null;
  return (
    <div
      className={`notice ${notice.kind}`}
      role={notice.kind === "error" ? "alert" : "status"}
    >
      <div>
        <p>
          {notice.kind === "error"
            ? errorText(store.locale(), notice.code)
            : t(notice.key)}
        </p>
        {notice.kind === "error" && notice.details.length > 0 && (
          <ul>{notice.details.map(detailRow)}</ul>
        )}
      </div>
      <IconButton action="dismiss" label={t("dismiss")}>
        <X size={17} />
      </IconButton>
    </div>
  );
}
function detailRow(detail: string, index: number) {
  return <li key={index}>{detail}</li>;
}
function Page(props: { state: store.AppState }) {
  switch (props.state.page) {
    case "study":
      return <StudyPage state={props.state} />;
    case "library":
      return <Library state={props.state} />;
    case "import":
      return <ImportPage state={props.state} />;
    case "stats":
      return <Stats state={props.state} />;
    default:
      return assertNever(props.state.page);
  }
}
function Welcome() {
  return (
    <section className="welcome paper">
      <div className="welcome-art" aria-hidden="true">
        <Sprout size={62} strokeWidth={1} />
        <span lang="ja">あ</span>
        <i>✳</i>
      </div>
      <p className="overline">HADIMAR</p>
      <h1>{t("welcome")}</h1>
      <p>{t("welcomeBody")}</p>
      <div className="actions">
        <Button action="import" className="secondary">
          <Upload size={16} />
          {t("import")}
        </Button>
        <Button action="example" className="primary">
          {t("example")}
          <ArrowRight size={17} />
        </Button>
      </div>
    </section>
  );
}
function StudyPage(props: { state: store.AppState }) {
  const state = props.state;
  if (store.snapshot().decks.length === 0) return <Welcome />;
  return (
    <section>
      <h1 className="sr-only">{t("study")}</h1>
      <StudyContent state={state} />
      <StudyProgress state={state} />
    </section>
  );
}
function StudyContent(props: { state: store.AppState }) {
  const study = props.state.study;
  switch (study.kind) {
    case "loading":
      return (
        <div className="paper empty" role="status">
          <LoaderCircle className="spin" aria-hidden="true" />
          <p>{t("loading")}</p>
        </div>
      );
    case "failed":
      return (
        <div className="paper empty">
          <Cloud />
          <h2>{t("offline")}</h2>
          <Button action="load-study" className="primary">
            {t("retry")}
          </Button>
        </div>
      );
    case "empty":
      return (
        <div className="paper empty">
          <CheckCheck className="empty-icon" />
          <h2>
            {t(props.state.studyMode === "scheduled" ? "noDue" : "modeEmpty")}
          </h2>
          <p>
            {t(
              props.state.studyMode === "scheduled"
                ? "noDueBody"
                : "modeEmptyHelp",
            )}
          </p>
          <Button action="library" className="primary">
            {t("library")}
            <ArrowRight size={16} />
          </Button>
          <Button action="load-study">{t("studyMore")}</Button>
        </div>
      );
    case "complete":
      return (
        <div className="paper empty">
          <Sprout className="empty-icon" size={44} />
          <span className="overline">
            {props.state.completed} {t("reviewed")}
          </span>
          <h2>{t("complete")}</h2>
          <p>{t("completeBody")}</p>
          <Button action="load-study" className="primary">
            {t("studyMore")}
            <ArrowRight size={16} />
          </Button>
          <Button action="library">{t("library")}</Button>
        </div>
      );
    case "question":
    case "checking":
    case "feedback":
    case "saving":
      return <ReviewCard state={props.state} />;
    default:
      return assertNever(study);
  }
}
function readingFrom(card: Card): string {
  return answerContent(card).reading;
}
function referenceFrom(card: Card): string {
  return answerContent(card).reference;
}
function cardLabel(card: Card): CopyKey {
  switch (card.kind) {
    case "recognition":
      return "read";
    case "production":
      return "produce";
    case "listening":
      return "listen";
    default:
      return assertNever(card);
  }
}
function ReviewCard(props: { state: store.AppState }) {
  const state = props.state;
  const question = store.currentQuestion(state.study);
  if (!question) return null;
  const card = question.item.card;
  const hasFurigana = cardAnnotation(card).kind === "ruby";
  const choices = answerChoices(
    card,
    store.snapshot().cards,
    question.item.progress.version,
  );
  const choosing =
    state.answerMode === "choice" && choices.kind === "available";
  const feedback =
    state.study.kind === "feedback" || state.study.kind === "saving";
  const canRetry =
    (state.study.kind === "feedback" || state.study.kind === "saving") &&
    store.hasPendingReview(state.study.feedback);
  const stale = store.isStale(question) && !canRetry;
  return (
    <>
      <div className="review-format-bar">
        <div
          className="answer-format"
          role="group"
          aria-label={t("answerFormat")}
        >
          <Button
            action="answer-mode"
            value="reveal"
            pressed={state.answerMode === "reveal"}
            disabled={
              state.study.kind === "checking" || state.study.kind === "saving"
            }
          >
            {t("formatCards")}
          </Button>
          <Button
            action="answer-mode"
            value="typed"
            pressed={state.answerMode === "typed"}
            disabled={
              state.study.kind === "checking" || state.study.kind === "saving"
            }
          >
            {t("formatType")}
          </Button>
          <Button
            action="answer-mode"
            value="choice"
            pressed={state.answerMode === "choice"}
            disabled={
              state.study.kind === "checking" || state.study.kind === "saving"
            }
          >
            {t("formatChoice")}
          </Button>
        </div>
      </div>
      <article
        className={`paper review-card${state.answerMode === "reveal" ? " reveal-mode" : ""}${stale ? " is-stale" : ""}`}
        aria-busy={
          state.study.kind === "checking" || state.study.kind === "saving"
        }
      >
        {stale && (
          <div className="stale-message" role="alert">
            <p>{t("stale")}</p>
            <Button action="reload-card" className="secondary">
              {t("reloadCard")}
            </Button>
          </div>
        )}
        {store.snapshot().settings.themeId === "hollows" && (
          <HollowCompanion study={state.study} />
        )}
        <div className="prompt-area">
          <div className="card-toolbar">
            <span className="card-category">{cardCategory(card)}</span>
            <Button
              action="favorite"
              className="icon-button"
              label={t(
                store.snapshot().settings.favoriteCardIds.includes(card.id)
                  ? "unfavorite"
                  : "favorite",
              )}
              pressed={store
                .snapshot()
                .settings.favoriteCardIds.includes(card.id)}
              disabled={
                state.operation !== "idle" ||
                state.study.kind === "saving" ||
                state.study.kind === "checking"
              }
            >
              <Star
                size={19}
                fill={
                  store.snapshot().settings.favoriteCardIds.includes(card.id)
                    ? "currentColor"
                    : "none"
                }
              />
            </Button>
          </div>
          {card.kind === "listening" && !feedback ? (
            <div className="listening">
              <AudioButton recording={card.promptAudio} state={state} large />
              <span className="sound-wave" aria-hidden="true">
                ▂ ▅ ▃ ▇ ▄ ▆ ▃ ▅ ▂
              </span>
            </div>
          ) : (
            <div id="card-prompt" className="prompt" lang={card.promptLanguage}>
              <CardMarkdown card={card} text={card.front} />
            </div>
          )}
          {!hasFurigana &&
            (question.reading || feedback) &&
            readingFrom(card) && <p className="reading">{readingFrom(card)}</p>}
          <div className="prompt-tools">
            {card.kind !== "listening" &&
              !card.recordings.some(promptRecording.bind(null, card)) && (
                <Button
                  action="speak-prompt"
                  className="icon-button"
                  label={t("listenPrompt")}
                >
                  <Volume2 size={18} />
                </Button>
              )}
            {card.kind !== "listening" &&
              card.recordings
                .filter(promptRecording.bind(null, card))
                .map(audioButton.bind(null, state))}
            {card.recordings.length > 0 && (
              <Button action="speed" className="speed" label={t("speed")}>
                {state.speed}×
              </Button>
            )}
            {card.kind !== "listening" &&
              !hasFurigana &&
              readingFrom(card) &&
              !feedback && (
                <Button action="reading" className="text-button">
                  {t(question.reading ? "hideReading" : "showReading")}
                </Button>
              )}
          </div>
          {feedback && (
            <WordDrawers key={card.id} card={card} locale={store.locale()} />
          )}
        </div>
        {(state.study.kind === "question" ||
          state.study.kind === "checking") && (
          <div className="answer-area">
            {state.answerMode === "reveal" ? null : choosing &&
              choices.kind === "available" ? (
              <fieldset
                className="answer-choices"
                disabled={stale || state.study.kind === "checking"}
              >
                <legend>{t("chooseAnswer")}</legend>
                {choices.answers.map(
                  choiceButton.bind(
                    null,
                    card,
                    state.study.kind === "checking",
                  ),
                )}
                {state.study.kind === "checking" && (
                  <p role="status">{t("checking")}</p>
                )}
              </fieldset>
            ) : (
              <>
                {state.answerMode === "choice" && (
                  <p className="small">{t("choiceUnavailable")}</p>
                )}
                <label htmlFor="answer">
                  <span>{t("yourAnswer")}</span>
                  <small>
                    {languageName(store.locale(), card.answerLanguage)}
                  </small>
                </label>
                <textarea
                  onChange={handleChange}
                  id="answer"
                  name="answer"
                  rows={2}
                  maxLength={4000}
                  value={question.answer}
                  required
                  aria-describedby={
                    card.kind === "listening" ? undefined : "card-prompt"
                  }
                  lang={card.answerLanguage}
                  disabled={state.study.kind === "checking"}
                />
              </>
            )}
            <div className="actions">
              <Button
                action="reveal"
                className={
                  state.answerMode === "reveal" ? "primary" : "secondary"
                }
                disabled={state.study.kind === "checking"}
              >
                {t("reveal")}
              </Button>
              {!choosing && state.answerMode !== "reveal" && (
                <Button
                  action="check"
                  className="primary"
                  disabled={stale || state.study.kind === "checking"}
                >
                  {state.study.kind === "checking" ? (
                    <>
                      <LoaderCircle size={16} className="spin" />
                      {t("checking")}
                    </>
                  ) : (
                    <>
                      {t(
                        store.snapshot().evaluator === "available"
                          ? "check"
                          : "selfCheck",
                      )}
                      <kbd aria-hidden="true">↵</kbd>
                    </>
                  )}
                </Button>
              )}
            </div>
          </div>
        )}
        {(state.study.kind === "feedback" || state.study.kind === "saving") && (
          <FeedbackView
            feedback={state.study.feedback}
            saving={state.study.kind === "saving"}
            stale={stale}
            state={state}
          />
        )}
      </article>
    </>
  );
}
function choiceButton(
  card: Card,
  checking: boolean,
  answer: string,
  index: number,
) {
  return (
    <button
      type="button"
      key={answer}
      className="answer-choice"
      data-action="choose-answer"
      data-value={answer}
      disabled={checking}
    >
      <span className="choice-number" aria-hidden="true">
        {index + 1}
      </span>
      <span lang={card.answerLanguage}>{answer}</span>
    </button>
  );
}
type HollowMood = "neutral" | "success" | "retry";
function hollowMood(study: store.AppState["study"]): HollowMood {
  if (study.kind !== "feedback" && study.kind !== "saving") return "neutral";
  const outcome = store.effectiveOutcome(study.feedback);
  switch (outcome) {
    case "correct":
    case "minor_issue":
      return "success";
    case "partially_correct":
    case "incorrect":
      return "retry";
    case null:
      return "neutral";
    default:
      return assertNever(outcome);
  }
}
function HollowCompanion(props: { study: store.AppState["study"] }) {
  const mood = hollowMood(props.study);
  const reaction =
    props.study.kind === "feedback" || props.study.kind === "saving"
      ? props.study.feedback.reviewId
      : "waiting";
  return (
    <span
      key={`${reaction}:${mood}`}
      className={`hollow-companion mood-${mood}`}
      aria-hidden="true"
    >
      <span className="hollow-pose pose-neutral" />
      <span className="hollow-pose pose-success" />
      <span className="hollow-pose pose-retry" />
    </span>
  );
}
function promptRecording(card: Card, recording: Recording): boolean {
  return recording.language === card.promptLanguage;
}
function answerRecording(card: Card, recording: Recording): boolean {
  return recording.language === card.answerLanguage;
}
function audioButton(state: store.AppState, recording: Recording) {
  return (
    <AudioButton key={recording.language} recording={recording} state={state} />
  );
}
function AudioButton(props: {
  recording: Recording;
  state: store.AppState;
  large?: boolean;
}) {
  const active =
    props.state.audio.kind !== "idle" &&
    props.state.audio.id === props.recording.mediaId;
  const loading = props.state.audio.kind === "loading" && active;
  const name = languageName(store.locale(), props.recording.language);
  return (
    <Button
      action="audio"
      value={props.recording.mediaId}
      className={props.large ? "listen-main" : "audio-button"}
      label={`${name} · ${active ? t("pauseAudio") : t("playAudio")}`}
      pressed={active}
    >
      {loading ? (
        <LoaderCircle className="spin" size={props.large ? 27 : 17} />
      ) : active ? (
        <Pause size={props.large ? 27 : 17} />
      ) : (
        <Volume2 size={props.large ? 27 : 17} />
      )}
      {!props.large && <span>{name}</span>}
    </Button>
  );
}
function feedbackText(feedback: store.Feedback): {
  title: CopyKey;
  body: CopyKey;
  positive: boolean;
} {
  if (feedback.source === "revealed")
    return { title: "selfRate", body: "revealedHelp", positive: false };
  const evaluation = feedback.attempt?.evaluation;
  if (!evaluation)
    return { title: "selfRate", body: "unavailable", positive: false };
  switch (evaluation.kind) {
    case "classified":
      return classifiedFeedback(
        feedback.correction.kind === "corrected"
          ? feedback.correction.outcome
          : evaluation.outcome,
      );
    case "unavailable":
      return { title: "selfRate", body: "unavailable", positive: false };
    case "needs-review":
      return { title: "selfRate", body: "needsReview", positive: false };
    case "pending":
      return { title: "selfRate", body: "pendingHelp", positive: false };
    default:
      return assertNever(evaluation);
  }
}
function classifiedFeedback(outcome: import("../domain/model").Outcome): {
  title: CopyKey;
  body: CopyKey;
  positive: boolean;
} {
  switch (outcome) {
    case "correct":
      return { title: outcome, body: "correctHelp", positive: true };
    case "minor_issue":
      return { title: outcome, body: "minorHelp", positive: true };
    case "partially_correct":
      return { title: outcome, body: "partialHelp", positive: false };
    case "incorrect":
      return { title: outcome, body: "incorrectHelp", positive: false };
    default:
      return assertNever(outcome);
  }
}
function FeedbackView(props: {
  feedback: store.Feedback;
  saving: boolean;
  stale: boolean;
  state: store.AppState;
}) {
  const feedback = props.feedback;
  const card = feedback.item.card;
  const text = feedbackText(feedback);
  const classified = feedback.attempt?.evaluation.kind === "classified";
  const showStatus =
    classified ||
    (feedback.source === "typed" && store.snapshot().evaluator === "available");
  const differentAnswer =
    feedback.answer.trim().normalize("NFC") !==
    referenceFrom(card).trim().normalize("NFC");
  return (
    <div className="feedback">
      <div className="answer-summary">
        <div className="result-heading">
          {classified && (
            <span
              className={`result-icon ${text.positive ? "positive" : ""}`}
              aria-hidden="true"
            >
              {text.positive ? <Check size={18} /> : <CircleHelp size={18} />}
            </span>
          )}
          <div>
            <h2 id="feedback-heading" tabIndex={-1}>
              {classified ? t(text.title) : t("reference")}
            </h2>
            {showStatus && text.title !== "correct" && <p>{t(text.body)}</p>}
          </div>
        </div>
        {feedback.answer && differentAnswer && (
          <div className="submitted">
            <span className="small">{t("yourAnswer")}</span>
            <p lang={card.answerLanguage}>{feedback.answer}</p>
          </div>
        )}
        <div className="reference">
          {classified && <span className="small">{t("reference")}</span>}
          <div className="reference-row">
            <div lang={card.answerLanguage}>
              <CardMarkdown card={card} text={referenceFrom(card)} />
            </div>
            {card.recordings
              .filter(answerRecording.bind(null, card))
              .map(audioButton.bind(null, props.state))}
          </div>
        </div>
      </div>
      {feedback.attempt?.evaluation.kind === "classified" && (
        <details>
          <summary>{t("correctAssessment")}</summary>
          <label htmlFor="assessment">{t("assessment")}</label>
          <div className="select-control">
            <select
              onChange={handleChange}
              id="assessment"
              name="assessment"
              value={store.effectiveOutcome(feedback) ?? "correct"}
              disabled={props.saving || store.hasPendingReview(feedback)}
            >
              <option value="correct">{t("correctLabel")}</option>
              <option value="minor_issue">{t("minorLabel")}</option>
              <option value="partially_correct">{t("partialLabel")}</option>
              <option value="incorrect">{t("incorrectLabel")}</option>
            </select>
            <ChevronDown size={16} aria-hidden="true" />
          </div>
          <p className="small">{t("ratingMismatch")}</p>
        </details>
      )}
      {feedback.attempt?.evaluation.kind === "pending" && (
        <Button action="retry-check" className="text-button">
          {t("retry")}
        </Button>
      )}
      <fieldset
        className="rating-fieldset"
        disabled={
          props.saving || props.stale || store.hasPendingReview(feedback)
        }
      >
        <legend>{t("chooseRating")}</legend>
        <div className="ratings">
          {ratings.map(ratingButton.bind(null, feedback))}
        </div>
      </fieldset>
      <Button
        action="skip"
        className="text-button"
        disabled={props.saving || store.hasPendingReview(feedback)}
      >
        {t("skip")} <ArrowRight size={16} />
      </Button>
      <Button action="speak-answer" className="text-button">
        <Volume2 size={16} /> {t("listenAnswer")}
      </Button>
      <div className="save-status" role="status">
        {props.saving ? t("saving") : ""}
      </div>
      {!props.saving && store.hasPendingReview(feedback) && (
        <Button action="retry-save" className="primary">
          {t("retrySave")}
        </Button>
      )}
    </div>
  );
}
function ratingButton(feedback: store.Feedback, rating: RecallRating) {
  const hints: Record<RecallRating, CopyKey> = {
    again: "againHint",
    hard: "hardHint",
    good: "goodHint",
    easy: "easyHint",
  };
  return (
    <Button
      key={rating}
      action="rating"
      value={rating}
      className={`rating ${rating}`}
      disabled={
        (store.effectiveOutcome(feedback) === "incorrect" ||
          store.effectiveOutcome(feedback) === "partially_correct") &&
        rating !== "again"
      }
      title={t(hints[rating])}
    >
      <span>{t(rating)}</span>
      <small>{interval(feedback.item.previews[rating].schedule.due)}</small>
    </Button>
  );
}
function interval(due: number): string {
  const seconds = Math.max(1, (due - Date.now()) / 1000);
  const formatter = new Intl.NumberFormat(store.locale(), {
    style: "unit",
    unitDisplay: "short",
    unit: seconds < 3600 ? "minute" : seconds < 86400 ? "hour" : "day",
  });
  return formatter.format(
    Math.max(
      1,
      Math.round(
        seconds / (seconds < 3600 ? 60 : seconds < 86400 ? 3600 : 86400),
      ),
    ),
  );
}

function imagePath(card: Card, src: string): string {
  const entry = card.images.find(imageReferenceMatches.bind(null, src));
  return entry ? `${apiUrl}/api/media/${entry.mediaId}` : "";
}
function imageReferenceMatches(
  reference: string,
  image: Card["images"][number],
): boolean {
  return image.reference === reference;
}
function cardImage(card: Card, props: React.ComponentPropsWithoutRef<"img">) {
  const src = typeof props.src === "string" ? imagePath(card, props.src) : "";
  return src ? (
    <img src={src} alt={props.alt ?? ""} loading="lazy" />
  ) : (
    <span className="small">[{props.alt}]</span>
  );
}
function safeLink(props: React.ComponentPropsWithoutRef<"a">) {
  return (
    <a href={props.href} target="_blank" rel="noopener noreferrer">
      {props.children}
    </a>
  );
}
function CardMarkdown(props: { card: Card; text: string }) {
  const components: Components = {
    img: cardImage.bind(null, props.card),
    a: safeLink,
  };
  return (
    <Markdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[[rehypeFurigana, cardAnnotation(props.card)]]}
      components={components}
    >
      {props.text}
    </Markdown>
  );
}

function Library(props: { state: store.AppState }) {
  const collection = store.snapshot();
  const state = props.state;
  const cards = collection.cards.filter(libraryFilter.bind(null, state));
  return (
    <section className="decks-page paper">
      <PageHeading title={t("libraryTitle")}>
        <Button action="import" className="primary">
          <Upload size={16} />
          {t("import")}
        </Button>
      </PageHeading>
      <div className="library-toolbar">
        <label className="search">
          <Search size={18} />
          <input
            onChange={handleChange}
            name="search"
            type="search"
            value={state.search}
            placeholder={t("searchPlaceholder")}
            aria-label={t("search")}
          />
        </label>
        <Button
          action="archived"
          className="secondary"
          pressed={state.showArchived}
        >
          {t("archived")}
        </Button>
      </div>
      {collection.decks.length === 0 ? (
        <Welcome />
      ) : (
        <>
          <details className="deck-sources">
            <summary>{t("source")}</summary>
            {collection.decks
              .filter(selectedDeckFilter.bind(null, state.selectedDeck))
              .map(sourceRow)}
          </details>
          <p className="small">
            {cards.length} {t("cards")}
          </p>
          <div className="card-list">
            {cards.slice(0, state.visibleCards).map(libraryCard)}
          </div>
          {cards.length > state.visibleCards && (
            <Button action="more-cards" className="secondary">
              {t("moreCards")}
            </Button>
          )}
          {cards.length === 0 && (
            <div className="paper empty">
              <Search />
              <p>{t("emptySearch")}</p>
              <Button action="clear-filters" className="secondary">
                {t("clearFilters")}
              </Button>
            </div>
          )}
        </>
      )}
      <History state={state} />
    </section>
  );
}
function selectedDeckFilter(selected: string | null, deck: Deck): boolean {
  return selected === null || deck.id === selected;
}
function libraryFilter(state: store.AppState, card: Card): boolean {
  return (
    card.status === (state.showArchived ? "archived" : "active") &&
    deckScope(store.snapshot().decks, state.selectedDeck).has(card.deckId) &&
    (state.category === null || cardCategory(card) === state.category) &&
    `${card.front}\n${card.back}`
      .toLocaleLowerCase()
      .includes(state.search.toLocaleLowerCase())
  );
}
function sourceRow(deck: Deck) {
  return (
    <details className="source-row" key={deck.id}>
      <summary>
        <ChevronRight
          size={17}
          className="disclosure-arrow"
          aria-hidden="true"
        />
        <span>
          {deck.title}
          <small>{deck.sourcePath}</small>
        </span>
      </summary>
      <p className="small">{t("sourceHelp")}</p>
      <pre>{deck.source}</pre>
    </details>
  );
}
function libraryCard(card: Card) {
  const progress = store
    .snapshot()
    .progress.find(cardProgress.bind(null, card.id));
  return (
    <article className="library-card paper" key={card.id}>
      <div className="library-card-top">
        <span className="overline">{t(cardLabel(card))}</span>
        <span className="small">
          {card.status === "archived"
            ? t("archived")
            : progress?.schedule.state === "new"
              ? t("newCards")
              : progress
                ? new Intl.DateTimeFormat(store.locale(), {
                    dateStyle: "medium",
                  }).format(progress.schedule.due)
                : ""}
        </span>
      </div>
      <div className="library-prompt" lang={card.promptLanguage}>
        <CardMarkdown card={card} text={card.front} />
      </div>
      <div className="library-answer" lang={card.answerLanguage}>
        <CardMarkdown card={card} text={referenceFrom(card)} />
      </div>
      <div className="library-card-bottom">
        <small>
          {card.sourcePath}:{card.sourceLine}
        </small>
        {card.status === "active" && (
          <Button action="study-card" value={card.id} className="text-button">
            {t("study")} <ArrowRight size={14} />
          </Button>
        )}
        <Button action="history" value={card.id} className="text-button">
          {t("history")}
          <ChevronRight size={14} />
        </Button>
      </div>
    </article>
  );
}
function cardProgress(
  id: string,
  progress: ReturnType<typeof store.snapshot>["progress"][number],
): boolean {
  return progress.cardId === id;
}
function History(props: { state: store.AppState }) {
  const history = props.state.history;
  if (history.kind === "closed") return null;
  return (
    <section
      id="history-panel"
      tabIndex={-1}
      className="history-panel paper"
      aria-label={t("history")}
    >
      <div className="section-heading">
        <h2>{t("history")}</h2>
        <IconButton action="close-history" label={t("close")}>
          <X size={18} />
        </IconButton>
      </div>
      <small>{history.cardId}</small>
      {history.kind === "loading" ? (
        <LoaderCircle className="spin" />
      ) : (
        <>
          {history.value.reviews.length === 0 && <p>{t("historyEmpty")}</p>}
          <ol className="history-list">
            {history.value.reviews.toReversed().map(reviewRow)}
          </ol>
          {history.value.attempts.length > 0 && (
            <div className="attempt-history">
              <h3>
                {t("attempts")} · {history.value.attempts.length}
              </h3>
              {history.value.attempts.toReversed().map(attemptRow)}
            </div>
          )}
        </>
      )}
    </section>
  );
}
function reviewRow(review: Review) {
  return (
    <li key={review.input.id}>
      <time>
        {new Intl.DateTimeFormat(store.locale(), {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(review.reviewedAt)}
      </time>
      <span className={`rating-label ${review.input.rating}`}>
        {t(review.input.rating)}
      </span>
      <small>
        {review.input.kind === "evaluated"
          ? t(outcomeLabel(review.input.assessment))
          : t("selfRated")}
      </small>
      {review.input.kind === "evaluated" &&
        review.input.correction.kind === "corrected" && (
          <small>
            {t("learnerCorrection")}:{" "}
            {t(outcomeLabel(review.input.correction.outcome))}
          </small>
        )}
      <small>
        {t("nextReview")}:{" "}
        {new Intl.DateTimeFormat(store.locale(), {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(review.after.schedule.due)}
      </small>
    </li>
  );
}
function outcomeLabel(value: import("../domain/model").Outcome): CopyKey {
  switch (value) {
    case "correct":
      return "correctLabel";
    case "minor_issue":
      return "minorLabel";
    case "partially_correct":
      return "partialLabel";
    case "incorrect":
      return "incorrectLabel";
    default:
      return assertNever(value);
  }
}
function attemptRow(attempt: AnswerAttempt) {
  const evaluation = attempt.evaluation;
  return (
    <details key={attempt.id}>
      <summary>
        <time>
          {new Intl.DateTimeFormat(store.locale(), {
            dateStyle: "medium",
            timeStyle: "short",
          }).format(attempt.createdAt)}
        </time>{" "}
        ·{" "}
        {evaluation.kind === "classified"
          ? t(outcomeLabel(evaluation.outcome))
          : t("selfRated")}
      </summary>
      <blockquote className="submitted">{attempt.submittedText}</blockquote>
      <div className="small" lang={attempt.content.answerLanguage}>
        <CardMarkdown
          card={attempt.content}
          text={referenceFrom(attempt.content)}
        />
      </div>
      {(evaluation.kind === "classified" ||
        evaluation.kind === "needs-review") && (
        <small>
          {evaluation.evidence.model} · {attempt.rubricVersion}
        </small>
      )}
      {evaluation.kind === "unavailable" && (
        <p className="small">{t("unavailable")}</p>
      )}
      {evaluation.kind === "needs-review" && (
        <p className="small">{t("needsReview")}</p>
      )}
    </details>
  );
}

function ImportPage(props: { state: store.AppState }) {
  const importing = props.state.import;
  return (
    <section>
      <PageHeading title={t("importTitle")} />
      <div className="paper import-panel">
        <div className="import-icon">
          <FileText size={30} strokeWidth={1.2} />
        </div>
        <p>{t("importBody")}</p>
        <p className="small">{t("importHelp")}</p>
        {importing.kind === "choose" ? (
          <>
            <div className="file-choices">
              <label className="primary file-button">
                <Upload size={16} />
                {t("chooseFiles")}
                <input
                  onChange={handleChange}
                  type="file"
                  name="import-files"
                  multiple
                  accept=".md,.mp3,.wav,.m4a,.png,.jpg,.jpeg,.webp"
                />
              </label>
              <label className="secondary file-button">
                <FolderOpen size={17} />
                {t("chooseFolder")}
                <input
                  onChange={handleChange}
                  type="file"
                  name="import-files"
                  multiple
                  {...directoryAttributes}
                />
              </label>
            </div>
            <Button action="example" className="text-button">
              {t("example")}
              <ArrowRight size={15} />
            </Button>
            <details className="syntax-help">
              <summary>{t("source")}</summary>
              <pre>{exampleSyntax}</pre>
            </details>
          </>
        ) : importing.kind === "reading" ? (
          <p role="status">
            <LoaderCircle className="spin" size={18} />
            {t("fileReading")}
          </p>
        ) : (
          <ImportPreviewView state={props.state} />
        )}
      </div>
    </section>
  );
}
const directoryAttributes = { webkitdirectory: "", directory: "" };
const exampleSyntax = `---\ndeck_id: japanese\ntitle: Everyday Japanese\nprompt_language: ja\nanswer_language: en\n---\n\n<!-- card id="station" kind="recognition" -->\nえきは どこですか。\n?\nWhere is the station?\n**Romaji:** eki wa doko desu ka.\n\n<!-- card id="water" kind="recognition" -->\nみず::water`;
function ImportPreviewView(props: { state: store.AppState }) {
  const importing = props.state.import;
  if (importing.kind !== "preview" && importing.kind !== "applying")
    return null;
  const counts = {
    add: 0,
    edit: 0,
    move: 0,
    archive: 0,
    reactivate: 0,
    unchanged: 0,
  };
  for (const change of importing.preview.changes) counts[change.kind]++;
  return (
    <div className="import-preview">
      <h2>{t("preview")}</h2>
      <p>{t("importReady")}</p>
      <div className="import-counts">
        {Object.entries(counts).map(importCount)}
      </div>
      <ul className="import-changes" tabIndex={0} aria-label={t("preview")}>
        {importing.preview.changes.map(importChange)}
      </ul>
      <div className="actions">
        <Button
          action="cancel-import"
          className="text-button"
          disabled={importing.kind === "applying"}
        >
          {t("cancel")}
        </Button>
        <Button
          action="preview-import"
          className="secondary"
          disabled={importing.kind === "applying"}
        >
          {t("preview")}
        </Button>
        <Button
          action="apply-import"
          className="primary"
          disabled={importing.kind === "applying"}
        >
          {t(importing.kind === "applying" ? "importApplying" : "apply")}
          <ArrowRight size={16} />
        </Button>
      </div>
    </div>
  );
}
function importCount(entry: [string, number]) {
  const key = importChangeKey(entry[0]);
  return (
    <div key={entry[0]}>
      <strong>{entry[1]}</strong>
      <small>{t(key)}</small>
    </div>
  );
}
function importChange(change: { cardId: string; kind: string }) {
  return (
    <li key={change.cardId}>
      <code>{change.cardId}</code>
      <span>{t(importChangeKey(change.kind))}</span>
    </li>
  );
}
function importChangeKey(value: string): CopyKey {
  switch (value) {
    case "add":
    case "edit":
    case "move":
    case "archive":
    case "reactivate":
    case "unchanged":
      return value;
    default:
      throw new Error("Unknown import change");
  }
}

function Settings(props: { state: store.AppState }) {
  const settings = store.snapshot().settings;
  return (
    <section>
      <div className="settings-grid">
        <section className="paper settings-panel">
          <h2>
            <SunMoon size={20} />
            {t("theme")}
          </h2>
          <div className="theme-options" role="group" aria-label={t("theme")}>
            {themes.map(themeOption.bind(null, props.state))}
          </div>
          <h2>{t("interfaceLanguage")}</h2>
          <div
            className="segmented"
            role="group"
            aria-label={t("interfaceLanguage")}
          >
            <Button
              action="locale"
              value="en"
              pressed={settings.locale === "en"}
              disabled={props.state.operation !== "idle"}
            >
              English
            </Button>
            <Button
              action="locale"
              value="fr"
              pressed={settings.locale === "fr"}
              disabled={props.state.operation !== "idle"}
            >
              Français
            </Button>
          </div>
          <p className="small">{t("answerLanguageHelp")}</p>
          <form name="preferences" key={settings.version}>
            <label htmlFor="timezone">{t("timezone")}</label>
            <input
              onChange={handleChange}
              id="timezone"
              name="timezone"
              defaultValue={settings.timezone}
              required
              list="timezones"
            />
            <datalist id="timezones">
              <option>Asia/Tokyo</option>
              <option>Europe/Paris</option>
              <option>Europe/London</option>
              <option>America/New_York</option>
              <option>UTC</option>
            </datalist>
            <label htmlFor="dailyNewLimit">{t("dailyLimit")}</label>
            <input
              onChange={handleChange}
              id="dailyNewLimit"
              name="dailyNewLimit"
              type="number"
              min={0}
              max={100}
              required
              defaultValue={settings.dailyNewLimit}
            />
            <button
              type="submit"
              className="primary"
              disabled={props.state.operation !== "idle"}
            >
              {t("save")}
            </button>
          </form>
        </section>
        <section className="paper settings-panel">
          <h2>
            <Cloud size={20} />
            {t("backup")}
          </h2>
          <p className="small">{t("backupHelp")}</p>
          <Button action="test-audio" className="secondary">
            <Volume2 size={17} />
            {t("testAudio")}
          </Button>
          <details className="reset-progress">
            <summary>{t("resetProgress")}</summary>
            <p>{t("resetWarning")}</p>
            <Button
              action="reset-progress"
              className="secondary"
              disabled={props.state.operation !== "idle"}
            >
              {t("resetProgress")}
            </Button>
          </details>
          <Button
            action="export"
            className="secondary"
            disabled={props.state.operation !== "idle"}
          >
            <Download size={17} />
            {t(
              props.state.operation === "export" ? "exportWorking" : "download",
            )}
          </Button>
          <label className="secondary file-button">
            <Upload size={17} />
            {t("restore")}
            <input
              onChange={handleChange}
              type="file"
              name="backup-file"
              accept="application/json,.json"
              disabled={props.state.operation !== "idle"}
            />
          </label>
          {props.state.backup.kind === "ready" && (
            <div className="restore-preview">
              <h3>{t("preview")}</h3>
              <p>
                {props.state.backup.value.collection.cards.length} {t("cards")}{" "}
                · {props.state.backup.value.collection.reviews.length}{" "}
                {t("totalReviews")}
              </p>
              <p>{t("restoreWarning")}</p>
              <Button
                action="restore"
                className="primary"
                disabled={props.state.operation !== "idle"}
              >
                {t("restoreConfirm")}
              </Button>
              <Button
                action="cancel-restore"
                disabled={props.state.operation !== "idle"}
              >
                {t("cancel")}
              </Button>
            </div>
          )}
        </section>
      </div>
    </section>
  );
}
function themeName(theme: (typeof themes)[number]): string {
  if (store.locale() !== "fr") return theme.name;
  if (theme.id === "night") return "Nuit";
  if (theme.id === "hollows") return "Village des ombres";
  return theme.name;
}
function themeOption(state: store.AppState, theme: (typeof themes)[number]) {
  return (
    <Button
      key={theme.id}
      action="theme"
      value={theme.id}
      className="theme-option"
      pressed={store.snapshot().settings.themeId === theme.id}
      disabled={state.operation !== "idle"}
    >
      <span
        className="theme-preview"
        aria-hidden="true"
        style={{
          background: theme.colors.background,
          color: theme.colors.primary,
        }}
      >
        <span style={{ background: theme.colors.primary }} />
        <span style={{ background: theme.colors.accent }} />
        <span style={{ background: theme.colors.sceneEnd }} />
      </span>
      <span>{themeName(theme)}</span>
      {store.snapshot().settings.themeId === theme.id && <Check size={14} />}
    </Button>
  );
}
function Stats(props: { state: store.AppState }) {
  const stats = props.state.stats;
  if (stats.kind === "failed")
    return (
      <section>
        <PageHeading title={t("progressTitle")} />
        <div className="paper empty">
          <Cloud />
          <p>{t("progressFailed")}</p>
          <Button action="stats" className="primary">
            {t("retry")}
          </Button>
        </div>
      </section>
    );
  return (
    <section>
      <PageHeading title={t("progressTitle")} />
      {stats.kind !== "ready" ? (
        <div className="paper empty" role="status">
          <LoaderCircle className="spin" aria-hidden="true" />
          <p>{t("loading")}</p>
        </div>
      ) : (
        <>
          <div className="stat-grid">
            <Stat
              value={String(store.snapshot().settings.favoriteCardIds.length)}
              label={t("modeFavorites")}
            />
            <Stat
              value={String(stats.value.reviews)}
              label={t("totalReviews")}
            />
            <Stat
              value={
                stats.value.reviews
                  ? new Intl.NumberFormat(store.locale(), {
                      style: "percent",
                    }).format(stats.value.successful / stats.value.reviews)
                  : "—"
              }
              label={t("recall")}
            />
            <Stat value={String(stats.value.due)} label={t("due")} />
          </div>
          <ReviewActivity days={stats.value.activity} />
          <section className="paper settings-panel">
            <h2>{t("ratingLabel")}</h2>
            <p className="small">{t("recallHelp")}</p>
            <div className="rating-stats">
              {ratings.map(statRating.bind(null, stats.value.ratings))}
            </div>
          </section>
        </>
      )}
    </section>
  );
}
type ActivityDay = { date: string; count: number };
function ReviewActivity(props: { days: ActivityDay[] }) {
  let maximum = 1;
  for (const day of props.days) maximum = Math.max(maximum, day.count);
  return (
    <section className="paper activity-panel">
      <h2>
        {store.locale() === "fr"
          ? "Révisions · 7 derniers jours"
          : "Reviews · past 7 days"}
      </h2>
      <ol className="activity-chart">
        {props.days.map(activityDay.bind(null, maximum))}
      </ol>
    </section>
  );
}
function activityDay(maximum: number, day: ActivityDay) {
  const date = new Date(`${day.date}T12:00:00Z`);
  const label = new Intl.DateTimeFormat(store.locale(), {
    weekday: "short",
    timeZone: "UTC",
  }).format(date);
  const fullDate = new Intl.DateTimeFormat(store.locale(), {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(date);
  return (
    <li key={day.date} aria-label={`${fullDate}: ${day.count}`}>
      <div className="activity-column">
        <div
          className="activity-bar"
          style={{ height: `${(day.count / maximum) * 100}%` }}
        >
          <span>{day.count}</span>
        </div>
      </div>
      <span className="activity-day">{label}</span>
    </li>
  );
}
function Stat(props: { value: string; label: string }) {
  return (
    <div className="stat">
      <strong>{props.value}</strong>
      <span>{props.label}</span>
    </div>
  );
}
function statRating(
  counts: Record<RecallRating, number>,
  rating: RecallRating,
) {
  return (
    <div key={rating} className={`rating-label ${rating}`}>
      <span>{t(rating)}</span>
      <strong>{counts[rating]}</strong>
    </div>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("App root is missing");
createRoot(root).render(<App />);
store.pageFromLocation();
store.startSync();
void store.initialize();

function categoryOption(label: string) {
  return (
    <option key={label} value={label}>
      {label}
    </option>
  );
}
function CategoryPicker(props: { state: store.AppState }) {
  const state = props.state;
  if (state.collection.kind !== "ready") return null;
  const items = categories(
    state.collection.value.cards,
    state.collection.value.decks,
    state.selectedDeck,
  );
  return (
    <div className="category-picker">
      <label className="sr-only" htmlFor="category">
        {t("category")}
      </label>
      <div className="select-control">
        <select
          id="category"
          name="category"
          value={state.category ?? ""}
          onChange={handleChange}
          disabled={
            state.study.kind === "saving" || state.study.kind === "checking"
          }
        >
          <option value="">{t("allCategories")}</option>
          {items.map(categoryOption)}
        </select>
        <ChevronDown size={16} aria-hidden="true" />
      </div>
      {state.page === "study" && (
        <Button
          action="shuffle"
          className="icon-button"
          label={t("shuffle")}
          title={t("shuffle")}
          pressed={state.shuffle}
          disabled={
            state.study.kind === "saving" || state.study.kind === "checking"
          }
        >
          <Shuffle size={18} />
        </Button>
      )}
    </div>
  );
}
