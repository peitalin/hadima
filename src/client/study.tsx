import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from "react";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  CircleHelp,
  LoaderCircle,
  Minus,
  Pause,
  Plus,
  Star,
  Type,
  Volume2,
} from "lucide-react";
import { answerChoices } from "../domain/answer-choices";
import { cardCategory } from "../domain/categories";
import {
  assertNever,
  ratings,
  type Card,
  type Outcome,
  type RecallRating,
  type Recording,
  type Schedule,
} from "../domain/model";
import {
  CardMarkdown,
  notesFrom,
  readingFrom,
  referenceFrom,
} from "./card-markdown";
import { languageName, type CopyKey } from "./copy";
import { handleChange } from "./events";
import { cardAnnotation } from "./furigana";
import { t } from "./i18n";
import * as store from "./store";
import { StudyOptions } from "./study-options";
import { Button, IconButton } from "./ui/button";
import { Select } from "./ui/select";

// A long sentence or a test question with options uses a reading size.
function longPrompt(card: Card): boolean {
  return card.front.length > 30 || card.front.includes("\n");
}
export function StudySession(props: { state: store.AppState }) {
  const state = props.state;
  useEffect(listenForSessionKeys, []);
  const question = store.currentQuestion(state.study);
  if (!question) return null;
  return (
    <section className="session">
      <h1 className="sr-only">{t("study")}</h1>
      {/* The bar floats at the top while the page scrolls. */}
      <StudyBar state={state} />
      <ReviewCard state={state} />
      <KeyHints state={state} />
    </section>
  );
}

function StudyBar(props: { state: store.AppState }) {
  const state = props.state;
  const busy = state.study.kind === "checking";
  const bar = useRef<HTMLDivElement | null>(null);
  return (
    <div className="study-bar" ref={bar}>
      <div className="study-bar-row">
        <IconButton action="end-study" label={t("backToToday")}>
          <ChevronLeft size={19} />
        </IconButton>
        <StudyOptions state={state} bar={bar} />
        <div
          className="answer-format"
          role="group"
          aria-label={t("answerFormat")}
        >
          {formatButton(state, busy, "reveal", "formatCards")}
          {formatButton(state, busy, "typed", "formatWriting")}
          {formatButton(state, busy, "choice", "formatChoice")}
        </div>
        <span className="session-count">
          <strong>{state.completed}</strong>/{state.sessionTotal}
        </span>
      </div>
      <progress
        className="session-progress"
        aria-label={t("sessionProgress")}
        value={state.completed}
        max={Math.max(1, state.sessionTotal)}
      />
    </div>
  );
}
function formatButton(
  state: store.AppState,
  busy: boolean,
  mode: store.AppState["answerMode"],
  label: CopyKey,
) {
  return (
    <Button
      action="answer-mode"
      value={mode}
      pressed={state.answerMode === mode}
      disabled={busy}
    >
      {t(label)}
    </Button>
  );
}

function ReviewCard(props: { state: store.AppState }) {
  const state = props.state;
  const question = store.currentQuestion(state.study);
  const cardId = question?.item.card.id ?? null;
  const panel = useRef<HTMLElement>(null);
  const previousCard = useRef<Card["id"] | null>(null);
  useLayoutEffect(animateCardChange.bind(null, panel, previousCard, cardId), [
    cardId,
  ]);
  if (!question) return null;
  const card = question.item.card;
  const hasFurigana = cardAnnotation(card).kind === "ruby";
  const feedback = state.study.kind === "feedback";
  const stale = store.isStale(question);
  return (
    <article
      ref={panel}
      className={`review-card ${state.answerMode}-mode${stale ? " is-stale" : ""}`}
      aria-busy={state.study.kind === "checking"}
    >
      {store.snapshot().settings.themeId === "hollows" && (
        <HollowCompanion study={state.study} answerMode={state.answerMode} />
      )}
      <div className="review-resize">
        <div className="review-layout" ref={observeReviewLayout}>
          {stale && (
            <div className="stale-message" role="alert">
              <p>{t("stale")}</p>
              <Button action="reload-card" className="secondary">
                {t("reloadCard")}
              </Button>
            </div>
          )}
          <div className="card-body">
            <div className="prompt-area">
              <div className="card-toolbar">
                <span className="card-category">{cardCategory(card)}</span>
                <CardTools state={state} card={card} />
              </div>
              {card.kind === "listening" && !feedback ? (
                <div className="listening">
                  <div className="listening-audio">
                    {card.promptAudio ? (
                      <AudioButton
                        recording={card.promptAudio}
                        state={state}
                        large
                      />
                    ) : (
                      <PronunciationButton
                        state={state}
                        cardId={card.id}
                        large
                      />
                    )}
                    <SpeedControl state={state} />
                  </div>
                  <span className="sound-wave" aria-hidden="true">
                    ▂ ▅ ▃ ▇ ▄ ▆ ▃ ▅ ▂
                  </span>
                </div>
              ) : (
                <div className="prompt-row">
                  <div
                    id="card-prompt"
                    className={longPrompt(card) ? "prompt long" : "prompt"}
                    lang={card.promptLanguage}
                  >
                    <CardMarkdown card={card} text={card.front} />
                  </div>
                  <PromptAudio state={state} card={card} />
                </div>
              )}
              {!hasFurigana &&
                (question.reading || feedback) &&
                readingFrom(card) && (
                  <p className="reading">{readingFrom(card)}</p>
                )}
            </div>
            {(state.study.kind === "question" ||
              state.study.kind === "checking") && (
              <AnswerArea state={state} card={card} stale={stale} />
            )}
            {state.study.kind === "feedback" && (
              <FeedbackView feedback={state.study.feedback} state={state} />
            )}
          </div>
          {state.study.kind === "feedback" && (
            <RatingFooter feedback={state.study.feedback} stale={stale} />
          )}
        </div>
      </div>
    </article>
  );
}
function AnswerArea(props: {
  state: store.AppState;
  card: Card;
  stale: boolean;
}) {
  const state = props.state;
  const card = props.card;
  const question = store.currentQuestion(state.study);
  if (!question) return null;
  const checking = state.study.kind === "checking";
  const choices = answerChoices(
    card,
    store.snapshot().cards,
    store.snapshot().decks,
    question.item.progress.version,
  );
  const choosing =
    state.answerMode === "choice" && choices.kind === "available";
  return (
    <div className="answer-area">
      {state.answerMode === "reveal" ? null : choosing &&
        choices.kind === "available" ? (
        <fieldset className="answer-choices" disabled={props.stale || checking}>
          <legend>{t("chooseAnswer")}</legend>
          {choices.answers.map(choiceButton.bind(null, card, checking))}
          {checking && <p role="status">{t("checking")}</p>}
        </fieldset>
      ) : (
        <>
          {state.answerMode === "choice" && (
            <p className="small">{t("choiceUnavailable")}</p>
          )}
          <label htmlFor="answer">
            <span>{t("yourAnswer")}</span>
            <small>{languageName(store.locale(), card.answerLanguage)}</small>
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
            disabled={checking}
          />
        </>
      )}
      <div className="actions">
        <Button
          action="reveal"
          className={state.answerMode === "reveal" ? "primary" : "secondary"}
          disabled={checking}
        >
          {t("reveal")}
        </Button>
        {!choosing && state.answerMode !== "reveal" && (
          <Button
            action="check"
            className="primary"
            disabled={props.stale || checking}
          >
            {checking ? (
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
  );
}
function animateCardChange(
  panel: RefObject<HTMLElement | null>,
  previousCard: RefObject<Card["id"] | null>,
  cardId: Card["id"] | null,
) {
  const changed =
    previousCard.current !== null && previousCard.current !== cardId;
  previousCard.current = cardId;
  if (
    !changed ||
    !panel.current ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;
  // Fade content only. Keep the card surface and companion stationary.
  const content = panel.current.querySelectorAll(
    ".prompt-area > *, .answer-area > *, .feedback > *",
  );
  const animations = Array.from(content, fadeCardContent);
  return cancelCardAnimations.bind(null, animations);
}
function fadeCardContent(element: Element): Animation {
  return element.animate([{ opacity: 0.55 }, { opacity: 1 }], {
    duration: 150,
    easing: "cubic-bezier(0.2, 0, 0, 1)",
  });
}
function cancelCardAnimations(animations: Animation[]): void {
  for (const animation of animations) animation.cancel();
}
// Observe the natural size while the outer frame eases to its new height.
function resizeReviewLayout(
  frame: HTMLDivElement,
  entries: ResizeObserverEntry[],
): void {
  const entry = entries[0];
  if (!entry) return;
  frame.style.height = `${entry.contentRect.height}px`;
}
function observeReviewLayout(content: HTMLDivElement | null) {
  if (!content) return;
  const frame = content.parentElement;
  if (!(frame instanceof HTMLDivElement)) return;
  frame.style.height = `${content.getBoundingClientRect().height}px`;
  const observer = new ResizeObserver(resizeReviewLayout.bind(null, frame));
  observer.observe(content);
  return observer.disconnect.bind(observer);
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

function KeyHints(props: { state: store.AppState }) {
  const state = props.state;
  if (state.study.kind !== "question") return null;
  return (
    <p className="key-hints" aria-hidden="true">
      {state.answerMode === "reveal" && (
        <>
          <kbd>Space</kbd> {t("reveal")}
        </>
      )}
      {state.answerMode === "typed" && (
        <>
          <kbd>Enter</kbd>{" "}
          {t(
            store.snapshot().evaluator === "available" ? "check" : "selfCheck",
          )}
        </>
      )}
      {state.answerMode === "choice" && (
        <>
          <kbd>1</kbd>–<kbd>4</kbd> {t("chooseAnswer")}
        </>
      )}
      {state.answerMode !== "typed" && (
        <>
          <span className="key-hint-gap" />
          <kbd>↵</kbd> {t("playAudio")}
          <span className="key-hint-gap" />
          <kbd>&lt;</kbd> <kbd>&gt;</kbd> {t("speed")}
        </>
      )}
    </p>
  );
}
// The reading and favorite buttons sit at the card's top edge, across from
// the category.
function CardTools(props: { state: store.AppState; card: Card }) {
  const state = props.state;
  const card = props.card;
  const question = store.currentQuestion(state.study);
  const favorite = store.snapshot().settings.favoriteCardIds.includes(card.id);
  const canShowReading =
    card.kind !== "listening" &&
    cardAnnotation(card).kind !== "ruby" &&
    readingFrom(card) &&
    state.study.kind !== "feedback";
  return (
    <div className="card-tools">
      {canShowReading && (
        <IconButton
          action="reading"
          label={t("showReading")}
          title={t(question?.reading ? "hideReading" : "showReading")}
          pressed={question?.reading ?? false}
        >
          <Type size={18} />
        </IconButton>
      )}
      <IconButton
        action="favorite"
        className="favorite-button"
        label={t(favorite ? "unfavorite" : "favorite")}
        title={t(favorite ? "unfavorite" : "favorite")}
        pressed={favorite}
        disabled={state.operation !== "idle" || state.study.kind === "checking"}
      >
        <Star size={18} fill={favorite ? "currentColor" : "none"} />
      </IconButton>
    </div>
  );
}
// The speed applies to every recording and to the device's voice. It sits
// beside the prompt's play button. The < and > keys step it too.
function SpeedControl(props: { state: store.AppState }) {
  const speed = props.state.speed;
  return (
    <span
      className="speed-control"
      role="group"
      aria-label={t("playbackSpeed")}
      title={t("speakingSpeed")}
    >
      <Button
        action="speed-down"
        label={t("slower")}
        disabled={speed === store.playbackSpeeds[0]}
      >
        <Minus size={15} aria-hidden="true" />
      </Button>
      <output className="speed-value">{speed}×</output>
      <Button
        action="speed-up"
        label={t("faster")}
        disabled={speed === store.playbackSpeeds.at(-1)}
      >
        <Plus size={15} aria-hidden="true" />
      </Button>
    </span>
  );
}

type HollowMood = "neutral" | "success" | "retry";
function hollowMood(study: store.AppState["study"]): HollowMood {
  if (study.kind !== "feedback") return "neutral";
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
type CompanionReaction =
  | { kind: "idle" }
  | { kind: "rated"; id: store.Feedback["reviewId"]; mood: HollowMood };
function cardsReaction(study: store.StudyState): CompanionReaction {
  if (study.kind !== "feedback" || study.feedback.rating === null)
    return { kind: "idle" };
  const rating = study.feedback.rating;
  let mood: HollowMood;
  switch (rating) {
    case "again":
      mood = "retry";
      break;
    case "easy":
      mood = "success";
      break;
    case "hard":
    case "good":
      mood = "neutral";
      break;
    default:
      return assertNever(rating);
  }
  return { kind: "rated", id: study.feedback.reviewId, mood };
}
function rememberCompanionReaction(
  setReaction: Dispatch<SetStateAction<CompanionReaction>>,
  reaction: CompanionReaction,
): void {
  if (reaction.kind === "rated") setReaction(reaction);
}
function expireCompanionReaction(
  setReaction: Dispatch<SetStateAction<CompanionReaction>>,
  reaction: CompanionReaction,
) {
  if (reaction.kind === "idle") return;
  // Keep the reaction visible as the next card arrives, without delaying it.
  const timer = window.setTimeout(
    setReaction.bind(null, { kind: "idle" }),
    1200,
  );
  return window.clearTimeout.bind(window, timer);
}
function HollowCompanion(props: {
  study: store.AppState["study"];
  answerMode: store.AppState["answerMode"];
}) {
  const [reaction, setReaction] = useState<CompanionReaction>({ kind: "idle" });
  const selected =
    props.answerMode === "reveal"
      ? cardsReaction(props.study)
      : ({ kind: "idle" } satisfies CompanionReaction);
  const selectedId = selected.kind === "rated" ? selected.id : null;
  const selectedMood = selected.kind === "rated" ? selected.mood : null;
  useEffect(rememberCompanionReaction.bind(null, setReaction, selected), [
    selectedId,
    selectedMood,
  ]);
  useEffect(expireCompanionReaction.bind(null, setReaction, reaction), [
    reaction,
  ]);
  let mood = hollowMood(props.study);
  if (props.answerMode === "reveal") {
    mood = reaction.kind === "rated" ? reaction.mood : "neutral";
  }
  return (
    <span className={`hollow-companion mood-${mood}`} aria-hidden="true">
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
// The prompt's audio sits beside the prompt as a large button, joined to the
// speed. Enter plays it. A card without a recording uses the device's voice.
function PromptAudio(props: { state: store.AppState; card: Card }) {
  const card = props.card;
  const recordings = card.recordings.filter(promptRecording.bind(null, card));
  return (
    <span className="prompt-audio">
      {recordings.length === 0 ? (
        <PronunciationButton state={props.state} cardId={card.id} />
      ) : (
        recordings.map(promptAudioButton.bind(null, props.state))
      )}
      <SpeedControl state={props.state} />
    </span>
  );
}
function promptAudioButton(state: store.AppState, recording: Recording) {
  return (
    <AudioButton
      key={recording.language}
      recording={recording}
      state={state}
      variant="prompt"
    />
  );
}
function PronunciationButton(props: {
  state: store.AppState;
  cardId: string;
  large?: boolean;
}) {
  const active =
    props.state.audio.kind !== "idle" &&
    props.state.audio.id ===
      `japanese-${props.cardId}-${props.state.japaneseVoice}`;
  const size = props.large ? 27 : 20;
  let icon = <Volume2 size={size} />;
  if (active) icon = <Pause size={size} />;
  if (active && props.state.audio.kind === "loading")
    icon = <LoaderCircle className="spin" size={size} />;
  const label = active ? t("pauseAudio") : t("playAudio");
  return (
    <Button
      action="speak-prompt"
      className={props.large ? "listen-main" : "play-prompt"}
      label={label}
      pressed={active}
    >
      {icon}
      {!props.large && (
        <>
          <span>{label}</span>
          <kbd aria-hidden="true">↵</kbd>
        </>
      )}
    </Button>
  );
}
function AudioButton(props: {
  recording: Recording;
  state: store.AppState;
  large?: boolean;
  variant?: "prompt";
}) {
  const active =
    props.state.audio.kind !== "idle" &&
    props.state.audio.id === props.recording.mediaId;
  const loading = props.state.audio.kind === "loading" && active;
  const name = languageName(store.locale(), props.recording.language);
  const prompt = props.variant === "prompt";
  const size = props.large ? 27 : prompt ? 20 : 17;
  const action = active ? t("pauseAudio") : t("playAudio");
  return (
    <Button
      action="audio"
      value={props.recording.mediaId}
      className={
        props.large ? "listen-main" : prompt ? "play-prompt" : "audio-button"
      }
      label={`${name} · ${action}`}
      pressed={active}
    >
      {loading ? (
        <LoaderCircle className="spin" size={size} />
      ) : active ? (
        <Pause size={size} />
      ) : (
        <Volume2 size={size} />
      )}
      {prompt ? (
        <>
          <span>{action}</span>
          <kbd aria-hidden="true">↵</kbd>
        </>
      ) : (
        !props.large && <span>{name}</span>
      )}
    </Button>
  );
}

// A Japanese answer without a recording uses the device's Japanese voice.
function AnswerSpeechButton(props: { state: store.AppState; card: Card }) {
  const audio = props.state.audio;
  const active =
    audio.kind !== "idle" && audio.id === store.answerSpeechId(props.card);
  return (
    <Button
      action="speak-answer"
      className="audio-button"
      label={t(active ? "pauseAnswer" : "playAnswer")}
      pressed={active}
    >
      {active ? <Pause size={17} /> : <Volume2 size={17} />}
    </Button>
  );
}

function feedbackText(feedback: store.Feedback): {
  title: CopyKey;
  body: CopyKey | null;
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
function classifiedFeedback(outcome: Outcome): {
  title: CopyKey;
  body: CopyKey | null;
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
      return { title: outcome, body: null, positive: false };
    default:
      return assertNever(outcome);
  }
}
function FeedbackView(props: {
  feedback: store.Feedback;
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
  const notes = notesFrom(card);
  const answerRecordings = card.recordings.filter(
    answerRecording.bind(null, card),
  );
  return (
    <div className="feedback">
      <hr className="card-divider" />
      <div className="answer-summary">
        <div
          className={`result-heading${classified ? " classified" : ""}${text.positive ? " positive" : ""}`}
        >
          {classified && (
            <span
              className={`result-icon ${text.positive ? "positive" : ""}`}
              aria-hidden="true"
            >
              {text.positive ? <Check size={16} /> : <CircleHelp size={16} />}
            </span>
          )}
          <div>
            <h2 id="feedback-heading" tabIndex={-1}>
              {classified ? t(text.title) : t("reference")}
            </h2>
            {showStatus && text.title !== "correct" && text.body && (
              <p>{t(text.body)}</p>
            )}
          </div>
        </div>
        <div className="reference">
          {classified && <span className="small">{t("reference")}</span>}
          <div className="reference-row">
            <div lang={card.answerLanguage}>
              <CardMarkdown card={card} text={referenceFrom(card)} />
            </div>
            {answerRecordings.map(audioButton.bind(null, props.state))}
            {answerRecordings.length === 0 && card.answerLanguage === "ja" && (
              <AnswerSpeechButton state={props.state} card={card} />
            )}
          </div>
        </div>
        {feedback.answer && differentAnswer && (
          <div className="submitted">
            <span className="small">{t("yourAnswer")}</span>
            <p lang={card.answerLanguage}>{feedback.answer}</p>
          </div>
        )}
        {notes && (
          <details className="card-notes">
            <summary>{t("notes")}</summary>
            <CardMarkdown card={card} text={notes} />
          </details>
        )}
      </div>
      {feedback.attempt?.evaluation.kind === "classified" && (
        <details className="assessment-correction">
          <summary>{t("correctAssessment")}</summary>
          <label htmlFor="assessment">{t("assessment")}</label>
          <Select
            id="assessment"
            value={store.effectiveOutcome(feedback) ?? "correct"}
            onValueChange={store.correctAssessment}
            options={[
              { value: "correct", label: t("correctLabel") },
              { value: "minor_issue", label: t("minorLabel") },
              { value: "partially_correct", label: t("partialLabel") },
              { value: "incorrect", label: t("incorrectLabel") },
            ]}
          />
          <p className="small">{t("ratingMismatch")}</p>
        </details>
      )}
      {feedback.attempt?.evaluation.kind === "pending" && (
        <Button action="retry-check" className="text-button">
          {t("retry")}
        </Button>
      )}
    </div>
  );
}
function suggestedRating(feedback: store.Feedback): RecallRating | null {
  const outcome = store.effectiveOutcome(feedback);
  switch (outcome) {
    case "correct":
      return "good";
    case "minor_issue":
      return "hard";
    case "partially_correct":
    case "incorrect":
      return "again";
    case null:
      return null;
    default:
      return assertNever(outcome);
  }
}
// Skip follows the ratings, so Tab reaches the ratings first. It stays
// available on a stale card.
function RatingFooter(props: { feedback: store.Feedback; stale: boolean }) {
  const feedback = props.feedback;
  return (
    <div className="rating-footer">
      <fieldset className="rating-fieldset" disabled={props.stale}>
        <legend className="sr-only">{t("chooseRating")}</legend>
        <div className="ratings">
          {ratings.map(
            ratingButton.bind(null, feedback, suggestedRating(feedback)),
          )}
        </div>
      </fieldset>
      <Button action="skip" className="text-button skip" title={t("skipHelp")}>
        {t("skip")} <ArrowRight size={16} aria-hidden="true" />
      </Button>
    </div>
  );
}
const ratingHints: Record<RecallRating, CopyKey> = {
  again: "againHint",
  hard: "hardHint",
  good: "goodHint",
  easy: "easyHint",
};
function ratingButton(
  feedback: store.Feedback,
  suggested: RecallRating | null,
  rating: RecallRating,
  index: number,
) {
  const outcome = store.effectiveOutcome(feedback);
  return (
    <Button
      key={rating}
      action="rating"
      value={rating}
      className={`rating ${rating}${suggested === rating ? " suggested" : ""}`}
      disabled={
        (outcome === "incorrect" || outcome === "partially_correct") &&
        rating !== "again"
      }
      title={t(ratingHints[rating])}
    >
      <kbd aria-hidden="true">{index + 1}</kbd>
      <span className="rating-name">
        <span className="rating-dot" aria-hidden="true" />
        {t(rating)}
      </span>
      <small>{interval(feedback.item.previews[rating].schedule)}</small>
    </Button>
  );
}
function interval(schedule: Schedule): string {
  if (schedule.state === "new")
    throw new Error("A rating preview must have a review time");
  const seconds = Math.max(1, (schedule.due - schedule.lastReview) / 1000);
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

// Space shows the answer. Number keys choose an answer or a rating.
function listenForSessionKeys() {
  document.addEventListener("keydown", sessionKey);
  return removeSessionKeys;
}
function removeSessionKeys(): void {
  document.removeEventListener("keydown", sessionKey);
}
function sessionKey(event: KeyboardEvent): void {
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey
  )
    return;
  const target = event.target;
  const state = store.getState();
  if (!state.studying || state.page !== "study") return;
  // The speed keys work with the focus on a button too, as after a click on
  // the speed control. They stay out of text fields and dialogs.
  if (
    (event.key === "<" || event.key === ">") &&
    !(
      target instanceof Element &&
      target.closest("input, textarea, select, [role=dialog], dialog")
    )
  ) {
    event.preventDefault();
    store.stepSpeed(event.key === "<" ? -1 : 1);
    return;
  }
  if (
    target instanceof Element &&
    target.closest(
      "input, textarea, select, button, a, summary, [role=dialog], dialog",
    )
  )
    return;
  let button: HTMLButtonElement | null = null;
  if (
    event.key === "Enter" &&
    (state.study.kind === "question" || state.study.kind === "feedback")
  )
    button = document.querySelector(".play-prompt, .listen-main");
  if (state.study.kind === "question") {
    if (event.key === " " && state.answerMode === "reveal")
      button = document.querySelector('[data-action="reveal"]');
    if (state.answerMode === "choice" && /^[1-9]$/.test(event.key))
      button =
        document.querySelectorAll<HTMLButtonElement>(".answer-choice")[
          Number(event.key) - 1
        ] ?? null;
  }
  if (state.study.kind === "feedback" && /^[1-4]$/.test(event.key)) {
    const rating = ratings[Number(event.key) - 1];
    if (rating)
      button = document.querySelector(
        `[data-action="rating"][data-value="${rating}"]`,
      );
  }
  if (!button || button.disabled) return;
  event.preventDefault();
  button.click();
}
