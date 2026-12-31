import { useMemo, useState } from "react";
import {
  BookOpen,
  ChevronLeft,
  FileText,
  Folder,
  Headphones,
  Layers,
  LoaderCircle,
  PenLine,
  Play,
  Search,
  X,
  type LucideIcon,
} from "lucide-react";
import { deckScope } from "../domain/categories";
import {
  assertNever,
  type AnswerAttempt,
  type Card,
  type Deck,
  type Outcome,
  type Review,
  type Snapshot,
} from "../domain/model";
import { answerLines } from "../domain/card-content";
import { deckGrammar } from "../domain/grammar";
import {
  CardMarkdown,
  SecondAnswerLine,
  cardLabel,
  referenceFrom,
} from "./card-markdown";
import type { CopyKey } from "./copy";
import { childDecks, deckCounts, matchesDeck, shortDeckTitle } from "./decks";
import { handleChange } from "./events";
import { format, t } from "./i18n";
import * as store from "./store";
import { Welcome } from "./today";
import { Button, IconButton } from "./ui/button";

// On a phone a deck shows this many lessons before "Show all".
const shortLessons = 6;

// The library, every deck, and the trash share one page: the deck's lessons,
// its cards, and a detail pane for the selected card. The trash lists the
// archived cards of every deck.
export function Library(props: { state: store.AppState }) {
  const snapshot = store.snapshot();
  if (snapshot.decks.length === 0) return <Welcome />;
  if (props.state.page === "trash")
    return <DeckPage key="trash" state={props.state} deck={null} trash />;
  const deck =
    snapshot.decks.find(matchesDeck.bind(null, props.state.libraryDeck)) ??
    null;
  return <DeckPage key={deck?.id ?? "all"} state={props.state} deck={deck} />;
}
function DeckPage(props: {
  state: store.AppState;
  deck: Deck | null;
  trash?: boolean;
}) {
  const state = props.state;
  const deck = props.deck;
  const trash = props.trash === true;
  const snapshot = store.snapshot();
  const counts = useMemo(
    deckCounts.bind(
      null,
      snapshot.decks,
      snapshot.cards,
      snapshot.progress,
      Date.now(),
    ),
    [snapshot],
  );
  const grammar = useMemo(
    () =>
      deck && !trash
        ? deckGrammar(snapshot.decks, snapshot.cards, deck.id)
        : null,
    [snapshot, deck, trash],
  );
  const children = trash ? [] : childDecks(snapshot.decks, deck?.id ?? null);
  const [allLessons, setAllLessons] = useState(false);
  const longList = deck !== null && children.length > shortLessons;
  const parent =
    deck?.parent.kind === "child"
      ? snapshot.decks.find(matchesDeck.bind(null, deck.parent.deckId))
      : undefined;
  let due = 0;
  if (deck) due = counts.get(deck.id)?.due ?? 0;
  else for (const root of children) due += counts.get(root.id)?.due ?? 0;
  const scope = deckScope(snapshot.decks, deck?.id ?? null);
  const cards = snapshot.cards.filter(
    libraryFilter.bind(null, state, trash ? "archived" : "active", scope),
  );
  const selected =
    state.history.kind === "closed" ? null : state.history.cardId;
  return (
    <section className="deck-page">
      <header className="deck-head">
        {deck && (
          <Button
            action="open-deck"
            value={parent?.id ?? ""}
            className="deck-back"
          >
            <ChevronLeft size={16} aria-hidden="true" />
            {parent?.title ?? t("libraryNav")}
          </Button>
        )}
        <div className="deck-title-row">
          <h1>{trash ? t("trash") : (deck?.title ?? t("libraryNav"))}</h1>
          {!trash && (
            <div className="deck-actions">
              {deck && grammar && (
                <Button
                  action="grammar"
                  value={deck.id}
                  className="secondary review-deck"
                >
                  <BookOpen size={16} aria-hidden="true" />
                  {t("grammar")}
                </Button>
              )}
              <Button
                action="study-deck"
                value={deck?.id ?? ""}
                className="primary review-deck"
              >
                <Layers size={16} aria-hidden="true" />
                {t("review")}
                {due > 0 && <span className="button-count">{due}</span>}
              </Button>
            </div>
          )}
        </div>
        {children.length > 0 && (
          <ul
            className={`subdeck-list${longList && !allLessons ? " short" : ""}`}
            aria-label={t("libraryTitle")}
          >
            {children.map(subdeck.bind(null, counts, deck !== null))}
          </ul>
        )}
        {longList && (
          <button
            type="button"
            className="text-button subdeck-more"
            aria-expanded={allLessons}
            onClick={setAllLessons.bind(null, !allLessons)}
          >
            {allLessons
              ? t("showFewerLessons")
              : format("showAllLessons", { count: `${children.length}` })}
          </button>
        )}
        <div className="library-toolbar">
          <label className="search">
            <Search size={17} aria-hidden="true" />
            <input
              onChange={handleChange}
              name="search"
              type="search"
              value={state.search}
              placeholder={t("searchPlaceholder")}
              aria-label={t("search")}
            />
          </label>
        </div>
      </header>
      <div className={`deck-body${selected ? " has-detail" : ""}`}>
        <div className="deck-cards">
          <p className="small card-count">
            {cards.length} {t("cards")}
          </p>
          {cards.length > 0 && (
            <ul className="card-list">
              {cards
                .slice(0, state.visibleCards)
                .map(
                  libraryCard.bind(null, snapshot, selected, scope.size > 1),
                )}
            </ul>
          )}
          {cards.length > state.visibleCards && (
            <Button action="more-cards" className="secondary">
              {t("moreCards")}
            </Button>
          )}
          {cards.length === 0 && (
            <div className="empty">
              <Search aria-hidden="true" />
              <p>{t("emptySearch")}</p>
              <Button action="clear-filters" className="secondary">
                {t("clearFilters")}
              </Button>
            </div>
          )}
          <details className="deck-sources">
            <summary>{t("source")}</summary>
            {snapshot.decks.filter(inScope.bind(null, scope)).map(sourceRow)}
          </details>
        </div>
        <CardDetail state={state} snapshot={snapshot} />
      </div>
    </section>
  );
}
function subdeck(
  counts: ReturnType<typeof deckCounts>,
  nested: boolean,
  deck: Deck,
) {
  const value = counts.get(deck.id);
  const Icon = deck.parent.kind === "root" ? Folder : FileText;
  return (
    <li key={deck.id}>
      <Button action="open-deck" value={deck.id} className="subdeck">
        <Icon size={15} aria-hidden="true" />
        <span>{nested ? shortDeckTitle(deck) : deck.title}</span>
        <small>
          {value?.due ? `${value.due} ${t("due")}` : `${value?.active ?? 0}`}
        </small>
      </Button>
    </li>
  );
}
function inScope(scope: Set<Deck["id"]>, deck: Deck): boolean {
  return scope.has(deck.id);
}
function libraryFilter(
  state: store.AppState,
  status: Card["status"],
  scope: Set<Deck["id"]>,
  card: Card,
): boolean {
  return (
    card.status === status &&
    scope.has(card.deckId) &&
    `${card.front}\n${card.back}`
      .toLocaleLowerCase()
      .includes(state.search.toLocaleLowerCase())
  );
}
function sourceRow(deck: Deck) {
  return (
    <details className="source-row" key={deck.id}>
      <summary>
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
function cardProgress(snapshot: Snapshot, card: Card) {
  return snapshot.progress.find(matchesCardProgress.bind(null, card.id));
}
function matchesCardProgress(
  id: string,
  progress: Snapshot["progress"][number],
): boolean {
  return progress.cardId === id;
}
type CardStatus = {
  kind: "archived" | "new" | "due" | "scheduled";
  text: string;
  // The short form fits a card row.
  short: string;
};
function cardStatus(snapshot: Snapshot, card: Card): CardStatus {
  if (card.status === "archived") {
    const text = t("archived");
    return { kind: "archived", text, short: text };
  }
  const progress = cardProgress(snapshot, card);
  if (!progress || progress.schedule.state === "new") {
    const text = t("statusNew");
    return { kind: "new", text, short: text };
  }
  if (progress.schedule.due <= Date.now())
    return { kind: "due", text: t("dueToday"), short: t("today") };
  const date = new Intl.DateTimeFormat(store.locale(), {
    dateStyle: "medium",
  }).format(progress.schedule.due);
  return {
    kind: "scheduled",
    text: `${t("dueOn")} ${date}`,
    short: new Intl.DateTimeFormat(store.locale(), {
      month: "short",
      day: "numeric",
    }).format(progress.schedule.due),
  };
}
const kindIcons: Record<Card["kind"], LucideIcon> = {
  recognition: BookOpen,
  production: PenLine,
  listening: Headphones,
};
// One row per card: the prompt, the answer, then its kind, lesson, and when it
// is due. The row opens the card's details; the play button studies it.
function libraryCard(
  snapshot: Snapshot,
  selected: string | null,
  showLesson: boolean,
  card: Card,
) {
  const status = cardStatus(snapshot, card);
  const KindIcon = kindIcons[card.kind];
  const deck = showLesson
    ? snapshot.decks.find(matchesDeck.bind(null, card.deckId))
    : undefined;
  const prompt = `card-${card.id}`;
  return (
    <li
      className={`library-card${selected === card.id ? " selected" : ""}`}
      key={card.id}
    >
      <span
        className={`card-status ${status.kind}`}
        title={status.text}
        aria-hidden="true"
      >
        <span className="status-dot" />
      </span>
      <div id={prompt} className="library-text">
        <span className="library-prompt" lang={card.promptLanguage}>
          <CardMarkdown card={card} text={card.front} />
        </span>
        <span className="library-answer" lang={card.answerLanguage}>
          <CardMarkdown card={card} text={referenceFrom(card)} />
        </span>
      </div>
      <span className="library-meta">
        <KindIcon size={14} aria-hidden="true" />
        <span className="sr-only">{t(cardLabel(card))}</span>
        {deck && <span className="library-lesson">{shortDeckTitle(deck)}</span>}
        <span className={`library-due ${status.kind}`} title={status.text}>
          <span aria-hidden="true">{status.short}</span>
          <span className="sr-only">{status.text}</span>
        </span>
      </span>
      <Button
        action="history"
        value={card.id}
        className="row-open"
        label={t("cardDetails")}
        pressed={selected === card.id}
        describedBy={prompt}
      />
      {card.status === "active" && (
        <IconButton
          action="study-card"
          value={card.id}
          className="row-study"
          label={t("study")}
          title={t("study")}
        >
          <Play size={15} />
        </IconButton>
      )}
    </li>
  );
}

function CardDetail(props: { state: store.AppState; snapshot: Snapshot }) {
  const history = props.state.history;
  if (history.kind === "closed") return null;
  const card = props.snapshot.cards.find(
    matchesCardId.bind(null, history.cardId),
  );
  const progress = card ? cardProgress(props.snapshot, card) : undefined;
  return (
    <aside
      id="history-panel"
      tabIndex={-1}
      className="card-detail"
      aria-label={t("history")}
    >
      <div className="card-detail-head">
        <span className="overline">{card ? t(cardLabel(card)) : ""}</span>
        <IconButton action="close-history" label={t("close")}>
          <X size={18} />
        </IconButton>
      </div>
      {card && (
        <>
          <div className="detail-prompt" lang={card.promptLanguage}>
            <CardMarkdown card={card} text={card.front} />
          </div>
          <div className="detail-answer" lang={card.answerLanguage}>
            <CardMarkdown card={card} text={answerLines(card).main} />
          </div>
          <SecondAnswerLine card={card} />
          <dl className="facts">
            <dt>{t("nextReview")}</dt>
            <dd>
              {!progress || progress.schedule.state === "new"
                ? t("statusNew")
                : formatDate(progress.schedule.due)}
            </dd>
            {history.kind === "ready" && (
              <>
                <dt>{t("reviewsLabel")}</dt>
                <dd>{history.value.reviews.length}</dd>
              </>
            )}
            <dt>{t("sourceLabel")}</dt>
            <dd>
              <code>
                {card.sourcePath}:{card.sourceLine}
              </code>
            </dd>
          </dl>
        </>
      )}
      <h2>{t("history")}</h2>
      {history.kind === "loading" ? (
        <LoaderCircle className="spin" aria-hidden="true" />
      ) : (
        <>
          {history.value.reviews.length === 0 && (
            <p className="small">{t("historyEmpty")}</p>
          )}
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
    </aside>
  );
}
function matchesCardId(id: string, card: Card): boolean {
  return card.id === id;
}
function formatDate(value: number): string {
  return new Intl.DateTimeFormat(store.locale(), {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(value);
}
function reviewRow(review: Review) {
  return (
    <li key={review.input.id}>
      <time>{formatDate(review.reviewedAt)}</time>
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
        {t("nextReview")}: {formatDate(review.after.schedule.due)}
      </small>
    </li>
  );
}
function outcomeLabel(value: Outcome): CopyKey {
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
        <time>{formatDate(attempt.createdAt)}</time> ·{" "}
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
    </details>
  );
}
