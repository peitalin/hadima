import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type Dispatch,
  type ReactNode,
  type RefObject,
  type SetStateAction,
} from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  CircleHelp,
  Layers,
  ListChecks,
  LoaderCircle,
  Minus,
  Pause,
  PencilLine,
  Plus,
  Star,
  Type,
  Volume2,
} from "lucide-react";
import { answerChoices } from "../domain/answer-choices";
import {
  answerContent,
  answerLines,
  usageNote,
  wordGlosses,
} from "../domain/card-content";
import { cardCategory } from "../domain/categories";
import { cardGrammar } from "../domain/grammar";
import {
  assertNever,
  ratings,
  type Card,
  type RecallRating,
  type Recording,
  type Schedule,
} from "../domain/model";
import { speakingCue } from "../domain/speaking";
import {
  CardMarkdown,
  SecondAnswerLine,
  readingFrom,
  referenceFrom,
} from "./card-markdown";
import { languageName, type CopyKey } from "./copy";
import { handleChange } from "./events";
import { cardAnnotation } from "./furigana";
import { t } from "./i18n";
import * as store from "./store";
import { StudyOptions } from "./study-options";
import { SpeakArea, SpeakLine, speakPrompt, VoiceButtons } from "./speak";
import { Button, IconButton } from "./ui/button";
import { WordChunks } from "./word-chunks";

// The text size follows the length of the text, so a long sentence fits.
// Length is in ems: a Japanese or other wide character takes about 1em, and
// a Latin character about half of that. A text with several lines, such as a
// test question with options, uses a reading size.
type TextLength = "short" | "medium" | "long" | "paragraph";
function textLength(text: string): TextLength {
  const plain = text.trim().replace(/[*_`#>]/g, "");
  if (plain.includes("\n")) return "paragraph";
  let ems = 0;
  for (const character of plain)
    ems +=
      /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u3000-\u303f\uff01-\uff60]/u.test(
        character,
      )
        ? 1
        : 0.55;
  if (ems <= 7) return "short";
  if (ems <= 14) return "medium";
  if (ems <= 30) return "long";
  return "paragraph";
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
  const bar = useRef<HTMLDivElement | null>(null);
  return (
    <div className="study-bar" ref={bar}>
      <div className="study-bar-row">
        <IconButton action="end-study" label={t("backToToday")}>
          <ChevronLeft size={19} />
        </IconButton>
        {state.studyMode === "speak" ? (
          <strong className="speak-title">{t("speak")}</strong>
        ) : (
          <StudyOptions state={state} bar={bar} />
        )}
        {store.answerFormat(state) !== "speak" && (
          <div
            className="answer-format"
            role="group"
            aria-label={t("answerFormat")}
          >
            {formatButton(state, "reveal", "formatCards", <Layers size={17} />)}
            {formatButton(
              state,
              "typed",
              "formatWriting",
              <PencilLine size={17} />,
            )}
            {formatButton(
              state,
              "choice",
              "formatChoice",
              <ListChecks size={18} />,
            )}
          </div>
        )}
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
  mode: store.AppState["answerMode"],
  label: CopyKey,
  icon: ReactNode,
) {
  return (
    <Button
      action="answer-mode"
      value={mode}
      pressed={state.answerMode === mode}
      title={t(label)}
    >
      {icon}
      <span>{t(label)}</span>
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
  const format = store.answerFormat(state);
  const speaking = format === "speak";
  const prompt = speaking ? speakPrompt(card) : card.front;
  return (
    <article
      ref={panel}
      className={`review-card ${format}-mode${stale ? " is-stale" : ""}`}
    >
      {store.snapshot().settings.themeId === "hollows" && (
        <HollowCompanion
          study={state.study}
          selfRated={format === "reveal" || speaking}
        />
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
                {/* The grammar point is a hint, so a sentence to say shows it
                    with the answer. */}
                {(feedback || !speaking || speakingCue(card)) && (
                  <CardCategory card={card} />
                )}
                <CardTools state={state} card={card} />
              </div>
              <div className="prompt-row">
                <div
                  id="card-prompt"
                  className="prompt"
                  data-length={textLength(prompt)}
                  lang={speaking ? "en" : card.promptLanguage}
                >
                  <CardMarkdown card={card} text={prompt} />
                </div>
                {speaking && (
                  <SpeakLine card={card} shown={question.reading || feedback} />
                )}
                {!speaking && speakingCue(card) && (
                  <p className="speak-line cue-line">{speakingCue(card)}</p>
                )}
                {(!speaking || speakingCue(card)) && (
                  <PromptAudio state={state} card={card} />
                )}
              </div>
              {!hasFurigana &&
                !speaking &&
                (question.reading || feedback) &&
                readingFrom(card) && (
                  <p className="reading">{readingFrom(card)}</p>
                )}
            </div>
            {state.study.kind === "question" &&
              (speaking ? (
                <SpeakArea state={state} card={card} stale={stale} />
              ) : (
                <AnswerArea state={state} card={card} stale={stale} />
              ))}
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
// The category opens the grammar point that explains the card.
function CardCategory(props: { card: Card }) {
  const category = cardCategory(props.card);
  if (!cardGrammar(store.snapshot().decks, props.card))
    return <span className="card-category">{category}</span>;
  return (
    <Button
      action="card-grammar"
      className="card-category card-grammar"
      label={`${t("grammar")}: ${category}`}
      title={t("showGrammar")}
    >
      <BookOpen size={15} aria-hidden="true" />
      <span>{category}</span>
    </Button>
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
        <fieldset
          className={`answer-choices${choices.answers.every(isShortChoice) ? " short" : ""}`}
          style={{ "--choice-count": choices.answers.length } as CSSProperties}
          disabled={props.stale}
        >
          <legend>{t("chooseAnswer")}</legend>
          {choices.answers.map(choiceButton.bind(null, card))}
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
            aria-describedby="card-prompt"
            lang={card.answerLanguage}
          />
        </>
      )}
      <div className="actions">
        <Button
          action="reveal"
          className={state.answerMode === "reveal" ? "primary" : "secondary"}
        >
          {t("reveal")}
        </Button>
        {!choosing && state.answerMode !== "reveal" && (
          <Button action="check" className="primary" disabled={props.stale}>
            {t("selfCheck")}
            <kbd aria-hidden="true">↵</kbd>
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
  // Fade content only. Keep the card surface and companion stationary. The two
  // rows of the prompt have no box on phones, so fade the parts in them.
  const content = panel.current.querySelectorAll(
    ".card-toolbar > *, .prompt-row > *, .reading, .answer-area > *, .feedback > *",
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
// Short answers, such as the option numbers of a practice test, share one
// row, so the question keeps the room.
function isShortChoice(answer: string): boolean {
  return [...answer].length <= 4;
}
function choiceButton(card: Card, answer: string, index: number) {
  // The key number is the answer itself, so it is not shown twice.
  const keyIsAnswer = answer === String(index + 1);
  return (
    <button
      type="button"
      key={answer}
      className="answer-choice"
      data-action="choose-answer"
      data-value={answer}
    >
      {!keyIsAnswer && (
        <span className="choice-number" aria-hidden="true">
          {index + 1}
        </span>
      )}
      <span lang={card.answerLanguage}>{answer}</span>
    </button>
  );
}

function KeyHints(props: { state: store.AppState }) {
  const state = props.state;
  const study = state.study;
  const format = store.answerFormat(state);
  if (study.kind === "question" && format === "typed")
    return (
      <p className="key-hints" aria-hidden="true">
        <kbd>Enter</kbd> {t("selfCheck")}
      </p>
    );
  if (study.kind !== "question" && study.kind !== "feedback") return null;
  const feedback = study.kind === "feedback";
  return (
    <p className="key-hints" aria-hidden="true">
      {(feedback || format === "choice") && (
        <>
          <kbd>1</kbd>–<kbd>4</kbd> {t(feedback ? "rate" : "chooseAnswer")}
          <span className="key-hint-gap" />
        </>
      )}
      {format === "speak" && (
        <>
          <kbd>R</kbd> {t("record")}
          <span className="key-hint-gap" />
        </>
      )}
      {(feedback ||
        format !== "speak" ||
        speakingCue(study.question.item.card)) && (
        <>
          <kbd>Space</kbd> {t("playAudio")}
          <span className="key-hint-gap" />
        </>
      )}
      <kbd>↵</kbd> {feedback ? t(enterRating(study.feedback)) : t("reveal")}
      <span className="key-hint-gap" />
      <kbd>&lt;</kbd> <kbd>&gt;</kbd> {t("speed")}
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
    store.answerFormat(state) !== "speak" &&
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
        disabled={state.operation !== "idle"}
      >
        <Star size={18} fill={favorite ? "currentColor" : "none"} />
      </IconButton>
      {/* Skip sits above the answer, so Tab from the answer reaches the
          ratings first. It stays available on a stale card. */}
      {state.study.kind === "feedback" && (
        <Button action="skip" className="skip-button" title={t("skipHelp")}>
          {t("skip")} <ArrowRight size={16} aria-hidden="true" />
        </Button>
      )}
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
  selfRated: boolean;
}) {
  const [reaction, setReaction] = useState<CompanionReaction>({ kind: "idle" });
  const selected = props.selfRated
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
  if (props.selfRated) {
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
        <PronunciationButton state={props.state} card={card} />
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
function PronunciationButton(props: { state: store.AppState; card: Card }) {
  const active =
    props.state.audio.kind !== "idle" &&
    props.state.audio.id === store.promptSpeechId(props.card);
  const size = 22;
  let icon = <Volume2 size={size} />;
  if (active) icon = <Pause size={size} />;
  if (active && props.state.audio.kind === "loading")
    icon = <LoaderCircle className="spin" size={size} />;
  const label = active ? t("pauseAudio") : t("playAudio");
  return (
    <Button
      action="speak-prompt"
      className="play-prompt"
      label={label}
      pressed={active}
    >
      {icon}
      <span>{label}</span>
      <kbd aria-hidden="true">Space</kbd>
    </Button>
  );
}
function AudioButton(props: {
  recording: Recording;
  state: store.AppState;
  variant?: "prompt";
}) {
  const active =
    props.state.audio.kind !== "idle" &&
    props.state.audio.id === props.recording.mediaId;
  const loading = props.state.audio.kind === "loading" && active;
  const name = languageName(store.locale(), props.recording.language);
  const prompt = props.variant === "prompt";
  const size = prompt ? 22 : 17;
  const action = active ? t("pauseAudio") : t("playAudio");
  return (
    <Button
      action="audio"
      value={props.recording.mediaId}
      className={prompt ? "play-prompt" : "audio-button"}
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
          <kbd aria-hidden="true">Space</kbd>
        </>
      ) : (
        <span>{name}</span>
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

function FeedbackView(props: {
  feedback: store.Feedback;
  state: store.AppState;
}) {
  const feedback = props.feedback;
  const card = feedback.item.card;
  const speaking = store.answerFormat(props.state) === "speak";
  const outcome = store.effectiveOutcome(feedback);
  const classified = outcome !== null;
  const positive = outcome === "correct" || outcome === "minor_issue";
  const differentAnswer =
    feedback.answer.trim().normalize("NFC") !==
    referenceFrom(card).trim().normalize("NFC");
  const answerRecordings = card.recordings.filter(
    answerRecording.bind(null, card),
  );
  return (
    <div className="feedback">
      <hr className="card-divider" />
      <div className="answer-summary">
        <div
          className={`result-heading${classified ? " classified" : ""}${positive ? " positive" : ""}`}
        >
          {classified && (
            <span
              className={`result-icon ${positive ? "positive" : ""}`}
              aria-hidden="true"
            >
              {positive ? <Check size={16} /> : <CircleHelp size={16} />}
            </span>
          )}
          <h2 id="feedback-heading" tabIndex={-1}>
            {classified ? t(outcome) : t("reference")}
          </h2>
        </div>
        <WordChunks
          state={props.state}
          card={card}
          furigana={speaking && card.answerLanguage !== "ja"}
        />
        {speaking && (
          <>
            {speakingCue(card) && <SecondAnswerLine card={card} />}
            <VoiceButtons state={props.state} />
          </>
        )}
        {!speaking && (
          <div className="reference">
            {classified && <span className="small">{t("reference")}</span>}
            <div
              className="reference-row"
              data-length={textLength(answerLines(card).main)}
            >
              <div lang={card.answerLanguage}>
                <CardMarkdown card={card} text={answerLines(card).main} />
              </div>
              {answerRecordings.map(audioButton.bind(null, props.state))}
              {answerRecordings.length === 0 &&
                card.answerLanguage === "ja" &&
                wordGlosses(card).length === 0 && (
                  <AnswerSpeechButton state={props.state} card={card} />
                )}
            </div>
            <SecondAnswerLine card={card} />
          </div>
        )}
        {feedback.answer && differentAnswer && (
          <div className="submitted">
            <span className="small">{t("yourAnswer")}</span>
            <p lang={card.answerLanguage}>{feedback.answer}</p>
          </div>
        )}
        <UsageNote card={card} />
        <CardNotes card={card} />
      </div>
    </div>
  );
}
function UsageNote(props: { card: Card }) {
  const usage = usageNote(props.card);
  return usage ? <p className="word-usage">{usage}</p> : null;
}
// The Notes lines give the meaning or the reason for the answer. They show
// below the answer without a tap, because the answer alone, such as a reading
// or an option number, does not teach the card.
function CardNotes(props: { card: Card }) {
  const notes = answerContent(props.card).notes;
  return notes ? (
    <div className="card-notes">
      <CardMarkdown card={props.card} text={notes} />
    </div>
  ) : null;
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
  return (
    <Button
      key={rating}
      action="rating"
      value={rating}
      className={`rating ${rating}${suggested === rating ? " suggested" : ""}`}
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

// The session keys work anywhere on the page, but not in a field, on a
// focused button or in a dialog.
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
  const button = sessionKeyButton(event.key, state);
  if (!button || button.disabled) return;
  event.preventDefault();
  button.click();
}
// Space plays the prompt. Enter presses the main button of the card: Show
// answer or Check on a question, and the suggested rating, or Good, on an
// answer. Number keys choose an answer or a rating.
function sessionKeyButton(
  key: string,
  state: store.AppState,
): HTMLButtonElement | null {
  const study = state.study;
  if (study.kind !== "question" && study.kind !== "feedback") return null;
  const format = store.answerFormat(state);
  if (key === " ") return document.querySelector(".play-prompt, .play-line");
  if (key === "r") return document.querySelector('[data-action="record"]');
  if (study.kind === "question") {
    if (key === "Enter")
      return document.querySelector(
        format === "typed" ? '[data-action="check"]' : '[data-action="reveal"]',
      );
    if (format === "choice" && /^[1-9]$/.test(key))
      return (
        document.querySelectorAll<HTMLButtonElement>(".answer-choice")[
          Number(key) - 1
        ] ?? null
      );
    return null;
  }
  const rating =
    key === "Enter"
      ? enterRating(study.feedback)
      : /^[1-4]$/.test(key)
        ? ratings[Number(key) - 1]
        : undefined;
  if (!rating) return null;
  return document.querySelector(
    `[data-action="rating"][data-value="${rating}"]`,
  );
}
function enterRating(feedback: store.Feedback): RecallRating {
  return suggestedRating(feedback) ?? "good";
}
