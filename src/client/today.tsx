import { useMemo, type ChangeEvent } from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCheck,
  ChevronRight,
  Clock,
  Cloud,
  Folder,
  LoaderCircle,
  Mic,
  MicOff,
  SkipForward,
  Sprout,
  Target,
  Upload,
  CalendarDays,
  type LucideIcon,
} from "lucide-react";
import { addDays, dateKey } from "../domain/dates";
import { deckGrammar } from "../domain/grammar";
import type { Progress, Snapshot } from "../domain/model";
import { readyToSay, speakingCue } from "../domain/speaking";
import { DayChart, type ChartDay } from "./day-chart";
import { shortDeckTitle } from "./decks";
import { t } from "./i18n";
import {
  lessonPlan,
  lessons,
  previousLesson,
  type Lesson,
  type Suggestion,
} from "./lessons";
import * as store from "./store";
import { StudyOptions } from "./study-options";
import { Button } from "./ui/button";

// Today shows what the session holds before it starts, then what to study
// next: the lesson in progress, suggested lessons, and the coming reviews.
export function TodayPage(props: { state: store.AppState }) {
  const state = props.state;
  const study = state.study;
  const newMode = state.studyMode === "new";
  return (
    <section className="today-page">
      <h1 className="sr-only">{t(newMode ? "newCardsNav" : "today")}</h1>
      <div className="today-hero">
        {study.kind === "loading" ? (
          <div className="today-status" role="status">
            <LoaderCircle className="spin" aria-hidden="true" />
            <p>{t("loading")}</p>
          </div>
        ) : study.kind === "failed" ? (
          <div className="today-status">
            <Cloud aria-hidden="true" />
            <h2>{t("offline")}</h2>
            <Button action="load-study" className="primary cta">
              {t("retry")}
            </Button>
          </div>
        ) : study.kind === "empty" ? (
          <div className="today-status">
            <CheckCheck className="empty-icon" aria-hidden="true" />
            <h2>
              {t(state.studyMode === "scheduled" ? "noDue" : "modeEmpty")}
            </h2>
            <p>
              {t(
                state.studyMode === "scheduled" ? "noDueBody" : "modeEmptyHelp",
              )}
            </p>
            <Button action="continue-practice" className="primary cta">
              {t("continuePractice")}
              <ArrowRight size={17} aria-hidden="true" />
            </Button>
            <SpeakButton state={state} />
            <StudyOptions state={state} />
          </div>
        ) : (
          <SessionHero state={state} />
        )}
        {!newMode && <WeekLine state={state} />}
      </div>
      {!newMode && state.collection.kind === "ready" && (
        <LessonSections state={state} snapshot={state.collection.value} />
      )}
    </section>
  );
}
function SessionHero(props: { state: store.AppState }) {
  const state = props.state;
  const newMode = state.studyMode === "new";
  const remaining = state.queue.slice(state.completed);
  let fresh = 0;
  for (const item of remaining)
    if (item.progress.schedule.state === "new") fresh++;
  const started = state.completed > 0 || state.study.kind !== "question";
  const number = new Intl.NumberFormat(store.locale());
  const timeZone = store.snapshot().settings.timezone;
  return (
    <>
      <p className="today-date">
        {new Intl.DateTimeFormat(store.locale(), {
          weekday: "long",
          day: "numeric",
          month: "long",
          timeZone,
        }).format(Date.now())}
      </p>
      <p className="today-count">
        {number.format(remaining.length)}{" "}
        {t(remaining.length === 1 ? "card" : "cards")}
      </p>
      <p className="today-detail">
        {newMode
          ? t("newCardsHelp")
          : `${number.format(remaining.length - fresh)} ${t("due")} · ${number.format(fresh)} ${t("newCards")}`}
      </p>
      <Button action="start-study" className="primary cta">
        {t(
          started
            ? "continueStudying"
            : newMode
              ? "learnNewCards"
              : "startStudying",
        )}
      </Button>
      {!newMode && <SpeakButton state={state} />}
      <StudyOptions state={state} />
    </>
  );
}
// The Speak mode needs conversation cards, or sentences that the learner reads
// well. The switch turns all speech off, for example on a train.
function SpeakButton(props: { state: store.AppState }) {
  const collection = props.state.collection;
  const snapshot = collection.kind === "ready" ? collection.value : null;
  const ready = useMemo(
    () => snapshot !== null && hasSpeech(snapshot),
    [snapshot],
  );
  if (!ready) return null;
  const canSpeak = props.state.canSpeak;
  const Icon = canSpeak ? Mic : MicOff;
  return (
    <div className="speak-cta">
      <Button action="speak" className="secondary" disabled={!canSpeak}>
        <Icon size={18} aria-hidden="true" />
        <span>
          {t("speak")}
          <small>{t(canSpeak ? "speakHelp" : "speakOffHelp")}</small>
        </span>
      </Button>
      <label title={t("canSpeak")}>
        <input
          type="checkbox"
          role="switch"
          name="can-speak"
          aria-label={t("canSpeak")}
          checked={canSpeak}
          onChange={changeCanSpeak}
        />
      </label>
    </div>
  );
}
function changeCanSpeak(event: ChangeEvent<HTMLInputElement>): void {
  void store.setCanSpeak(event.target.checked).catch(store.report);
}
function hasSpeech(snapshot: Snapshot): boolean {
  const progress = new Map<string, Progress>();
  for (const entry of snapshot.progress) progress.set(entry.cardId, entry);
  return snapshot.cards.some((card) => {
    const reading = progress.get(card.id);
    return (
      card.status === "active" &&
      reading !== undefined &&
      (speakingCue(card) !== "" || readyToSay(card, reading))
    );
  });
}

// Seven dots for the last seven days, today's reviews, and the run of days.
function WeekLine(props: { state: store.AppState }) {
  const stats = props.state.stats;
  if (stats.kind !== "ready") return null;
  const days = stats.value.activity;
  const today = days.at(-1)?.count ?? 0;
  const run = studyRun(days);
  const number = new Intl.NumberFormat(store.locale());
  return (
    <div className="week-line">
      <ol className="week-dots" aria-label={t("lastSevenDays")}>
        {days.map(weekDot.bind(null, days.length - 1))}
      </ol>
      <p>
        <strong>{number.format(today)}</strong>{" "}
        {t(today === 1 ? "reviewTodayCount" : "reviewsTodayCount")}
        {run > 0 && (
          <>
            {" · "}
            {number.format(run)}
            {run === days.length ? "+" : ""}{" "}
            {t(run === 1 ? "dayInRow" : "daysInRow")}
          </>
        )}
      </p>
    </div>
  );
}
function weekDot(
  last: number,
  day: { date: string; count: number },
  index: number,
) {
  const date = new Date(`${day.date}T12:00:00Z`);
  const format = new Intl.DateTimeFormat(store.locale(), {
    weekday: "narrow",
    timeZone: "UTC",
  });
  const full = new Intl.DateTimeFormat(store.locale(), {
    dateStyle: "full",
    timeZone: "UTC",
  });
  return (
    <li
      key={day.date}
      className={`${day.count > 0 ? "studied" : ""}${index === last ? " current" : ""}`}
      aria-label={`${full.format(date)}: ${day.count}`}
    >
      <span className="week-dot" aria-hidden="true" />
      <span aria-hidden="true">{format.format(date)}</span>
    </li>
  );
}
// Consecutive days with reviews, ending today. A day without reviews yet
// today does not break the run.
function studyRun(days: { count: number }[]): number {
  let run = 0;
  for (let index = days.length - 1; index >= 0; index--) {
    const count = days[index]?.count ?? 0;
    if (count > 0) run++;
    else if (index !== days.length - 1) break;
  }
  return run;
}

function LessonSections(props: { state: store.AppState; snapshot: Snapshot }) {
  const stats = props.state.stats;
  const struggling = stats.kind === "ready" ? stats.value.struggling : {};
  const snapshot = props.snapshot;
  const all = useMemo(lessons.bind(null, snapshot, struggling, Date.now()), [
    snapshot,
    struggling,
  ]);
  const plan = lessonPlan(all);
  return (
    <>
      {plan.current && (
        <ContinueCard lesson={plan.current} snapshot={snapshot} />
      )}
      {plan.suggestions.length > 0 && (
        <section className="today-section" aria-labelledby="suggested-lessons">
          <header className="today-section-head">
            <h2 id="suggested-lessons">{t("suggestedLessons")}</h2>
            <Button action="library" className="text-link">
              {t("libraryNav")}
              <ChevronRight size={15} aria-hidden="true" />
            </Button>
          </header>
          <ul className="suggestion-list">
            {plan.suggestions.map(suggestionRow.bind(null, all))}
          </ul>
        </section>
      )}
      <Forecast snapshot={snapshot} />
    </>
  );
}
function ContinueCard(props: { lesson: Lesson; snapshot: Snapshot }) {
  const lesson = props.lesson;
  const snapshot = props.snapshot;
  const grammar = useMemo(
    () => deckGrammar(snapshot.decks, snapshot.cards, lesson.deck.id),
    [snapshot, lesson.deck.id],
  );
  const number = new Intl.NumberFormat(store.locale());
  return (
    <section className="today-section" aria-labelledby="continue-lesson">
      <h2 id="continue-lesson">{t("continueHeading")}</h2>
      <div className="continue-card">
        <div className="continue-body">
          {lesson.collection && (
            <p className="lesson-collection">
              <Folder size={13} fill="currentColor" aria-hidden="true" />
              {lesson.collection.title}
            </p>
          )}
          <h3>{shortDeckTitle(lesson.deck)}</h3>
          <div className="lesson-progress">
            <progress max={lesson.total} value={lesson.learned}>
              {lesson.learned} / {lesson.total}
            </progress>
            <span>
              <strong>{number.format(lesson.learned)}</strong> /{" "}
              {number.format(lesson.total)} {t("learnedCount")}
            </span>
          </div>
          <p className="lesson-meta">
            {number.format(lesson.total - lesson.learned)} {t("newCards")}
            {" · "}
            {number.format(lesson.due)} {t("due")}
            {lesson.lastStudied !== null && (
              <>
                {" · "}
                {t("lastStudied")} {relativeDay(lesson.lastStudied)}
              </>
            )}
          </p>
        </div>
        <div className="continue-action">
          {grammar && (
            <Button
              action="grammar"
              value={lesson.deck.id}
              className="secondary"
            >
              <BookOpen size={16} aria-hidden="true" />
              {t("grammar")}
            </Button>
          )}
          <Button
            action="study-lesson"
            value={lesson.deck.id}
            className="secondary"
          >
            {t("continueLesson")}
            <ArrowRight size={16} aria-hidden="true" />
          </Button>
        </div>
      </div>
    </section>
  );
}
const suggestionIcons: Record<Suggestion["kind"], LucideIcon> = {
  next: SkipForward,
  struggling: Target,
  due: Clock,
};
function suggestionRow(all: Lesson[], suggestion: Suggestion) {
  const lesson = suggestion.lesson;
  const Icon = suggestionIcons[suggestion.kind];
  const number = new Intl.NumberFormat(store.locale());
  let reason: string;
  let detail: string;
  let action = "study-lesson";
  let label = t("startLesson");
  switch (suggestion.kind) {
    case "next": {
      const previous = previousLesson(all, lesson);
      reason = t("upNext");
      detail = previous
        ? `${t("afterLesson")} ${number.format(previous.position)}`
        : t("firstLesson");
      break;
    }
    case "struggling":
      reason = t("needsWork");
      detail = `${number.format(lesson.struggling)} ${t("cards")} ${t("ratedTerribleOrHard")}`;
      action = "practice-lesson";
      label = t("practice");
      break;
    case "due":
      reason = t("mostDue");
      detail = `${number.format(lesson.due)} ${t("cards")} ${t("toReview")}`;
      label = t("review");
      break;
  }
  return (
    <li key={lesson.deck.id} className={`suggestion ${suggestion.kind}`}>
      <span className="suggestion-icon" aria-hidden="true">
        <Icon size={17} />
      </span>
      <div className="suggestion-body">
        <p className="suggestion-reason">
          <strong>{reason}:</strong> {detail}
        </p>
        <h3>{shortDeckTitle(lesson.deck)}</h3>
        <p className="lesson-meta">
          {lesson.collection?.title}
          {lesson.collection && " · "}
          {number.format(lesson.learned)} / {number.format(lesson.total)}{" "}
          {t("learnedCount")}
        </p>
      </div>
      <Button action={action} value={lesson.deck.id} className="secondary">
        {label}
      </Button>
    </li>
  );
}
function relativeDay(time: number): string {
  const timeZone = store.snapshot().settings.timezone;
  const today = dateKey(Date.now(), timeZone);
  const day = dateKey(time, timeZone);
  const days = Math.round(
    (Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) /
      86400000,
  );
  return new Intl.RelativeTimeFormat(store.locale(), {
    numeric: "auto",
  }).format(days, "day");
}

// Reviews due on each of the next seven days. Overdue reviews count today.
function Forecast(props: { snapshot: Snapshot }) {
  const snapshot = props.snapshot;
  const days = useMemo(forecastDays.bind(null, snapshot, Date.now()), [
    snapshot,
  ]);
  return (
    <section className="today-section" aria-labelledby="coming-up">
      <header className="today-section-head">
        <h2 id="coming-up">{t("comingUp")}</h2>
        <p className="small">{t("dueNextWeek")}</p>
      </header>
      <DayChart days={days} />
    </section>
  );
}
function forecastDays(snapshot: Snapshot, now: number): ChartDay[] {
  const timeZone = snapshot.settings.timezone;
  const today = dateKey(now, timeZone);
  const days: ChartDay[] = [];
  for (let offset = 0; offset < 7; offset++)
    days.push({
      date: addDays(today, offset),
      count: 0,
      current: offset === 0,
    });
  const last = days.at(-1)?.date ?? today;
  const active = new Set<string>();
  for (const card of snapshot.cards)
    if (card.status === "active") active.add(card.id);
  for (const entry of snapshot.progress) {
    if (entry.schedule.state === "new" || !active.has(entry.cardId)) continue;
    const key = dateKey(entry.schedule.due, timeZone);
    if (key > last) continue;
    const day = key <= today ? days[0] : days.find(matchesDate.bind(null, key));
    if (day) day.count++;
  }
  return days;
}
function matchesDate(key: string, day: ChartDay): boolean {
  return day.date === key;
}

export function Welcome() {
  return (
    <section className="welcome">
      <div className="welcome-art" aria-hidden="true">
        <Sprout size={56} strokeWidth={1} />
        <span lang="ja">あ</span>
      </div>
      <h1>{t("welcome")}</h1>
      <p>{t("welcomeBody")}</p>
      <div className="actions">
        <Button action="import" className="secondary">
          <Upload size={16} aria-hidden="true" />
          {t("import")}
        </Button>
        <Button action="example" className="primary">
          {t("example")}
          <ArrowRight size={17} aria-hidden="true" />
        </Button>
      </div>
    </section>
  );
}

// The floating pill keeps today's review count in view outside a session.
export function TodayPill(props: { state: store.AppState }) {
  const stats = props.state.stats;
  if (stats.kind !== "ready") return null;
  const today = stats.value.activity.at(-1)?.count ?? 0;
  // Today and Progress show the same count, so only New cards shows the pill.
  const count = props.state.page === "study" && props.state.studyMode === "new";
  const hollows =
    props.state.collection.kind === "ready" &&
    props.state.collection.value.settings.themeId === "hollows";
  if (!count && !hollows) return null;
  return (
    <div className="floaters">
      {count && (
        <p className="today-pill">
          {new Intl.NumberFormat(store.locale()).format(today)}{" "}
          {t(today === 1 ? "reviewTodayCount" : "reviewsTodayCount")}
          <CalendarDays size={16} aria-hidden="true" />
        </p>
      )}
      {hollows && (
        <span className="companion-badge" aria-hidden="true">
          <span />
        </span>
      )}
    </div>
  );
}
