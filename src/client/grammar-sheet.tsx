import { useEffect, useMemo, useRef, type RefObject } from "react";
import { Pause, Play } from "lucide-react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cardCategory } from "../domain/categories";
import { answerContent, wordGlosses } from "../domain/card-content";
import { lessonGrammar, type GrammarPoint } from "../domain/grammar";
import type { Card, Deck, Snapshot } from "../domain/model";
import { shortDeckTitle } from "./decks";
import { annotatedParts, type RubySegment } from "./furigana";
import { t } from "./i18n";
import * as store from "./store";
import { Button } from "./ui/button";
import { Modal } from "./ui/modal";

const exampleLimit = 4;

// The grammar of a lesson: each point has its explanation and a few sentences
// from its own cards. It opens from the deck, from Today and from a card.
export function GrammarSheet(props: { state: store.AppState }) {
  const open = props.state.grammar;
  const snapshot =
    open && props.state.collection.kind === "ready"
      ? props.state.collection.value
      : null;
  const grammar = useMemo(
    () =>
      open && snapshot ? lessonGrammar(snapshot.decks, open.deckId) : null,
    [open, snapshot],
  );
  return (
    <Modal
      id="grammar"
      open={grammar !== null}
      title={grammar ? shortDeckTitle(grammar.deck) : ""}
      closeAction="close-grammar"
      className="grammar-sheet"
    >
      {grammar && snapshot && (
        <GrammarPoints
          state={props.state}
          snapshot={snapshot}
          deck={grammar.deck}
          points={grammar.points}
          current={open?.title ?? null}
        />
      )}
    </Modal>
  );
}
function GrammarPoints(props: {
  state: store.AppState;
  snapshot: Snapshot;
  deck: Deck;
  points: GrammarPoint[];
  current: string | null;
}) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(showPoint.bind(null, list, props.current), [props.current]);
  const asked =
    store.currentQuestion(props.state.study)?.item.card.front ?? null;
  return (
    <div ref={list}>
      <nav className="grammar-index" aria-label={t("grammarPoints")}>
        {props.points.map((point) => (
          <button
            type="button"
            key={point.title}
            className="subdeck"
            onClick={showPoint.bind(null, list, point.title)}
          >
            {point.title}
          </button>
        ))}
      </nav>
      {props.points.map((point) => (
        <section
          key={point.title}
          className="grammar-point"
          data-point={point.title}
          aria-label={point.title}
        >
          <h3 tabIndex={-1}>{point.title}</h3>
          <div className="grammar-text">
            <Markdown remarkPlugins={[remarkGfm]}>{point.text}</Markdown>
          </div>
          <Examples
            state={props.state}
            cards={examples(props.snapshot.cards, props.deck, point, asked)}
          />
        </section>
      ))}
    </div>
  );
}
// A card opens the sheet at its own point. Otherwise it opens at the top.
function showPoint(
  list: RefObject<HTMLDivElement | null>,
  title: string | null,
): void {
  if (title === null) {
    list.current?.closest("dialog")?.scrollTo({ top: 0 });
    return;
  }
  const point = list.current?.querySelector(
    `[data-point="${CSS.escape(title)}"]`,
  );
  point?.scrollIntoView({ block: "start" });
  point?.querySelector("h3")?.focus({ preventScroll: true });
}
// The sentence on the screen is not an example, because its answer can be hidden.
// Drills ask for a change of a sentence, so they are no example either.
function examples(
  cards: Card[],
  deck: Deck,
  point: GrammarPoint,
  asked: string | null,
): Card[] {
  return cards
    .filter(
      (card) =>
        card.deckId === deck.id &&
        card.status === "active" &&
        card.front !== asked &&
        card.answerLanguage === "en" &&
        cardCategory(card) === point.title &&
        wordGlosses(card).length > 0,
    )
    .sort((left, right) => left.sourceLine - right.sourceLine)
    .slice(0, exampleLimit);
}
function Examples(props: { state: store.AppState; cards: Card[] }) {
  if (props.cards.length === 0) return null;
  return (
    <>
      <h4>{t("examples")}</h4>
      <ul className="grammar-examples">
        {props.cards.map((card) => (
          <Example key={card.id} state={props.state} card={card} />
        ))}
      </ul>
    </>
  );
}
function Example(props: { state: store.AppState; card: Card }) {
  const words = wordGlosses(props.card);
  const parts = annotatedParts(
    props.card,
    words.map((word) => word.ja),
  );
  const audio = props.state.audio;
  const active =
    audio.kind !== "idle" && audio.id === store.promptSpeechId(props.card);
  return (
    <li className="word-line">
      <Button
        action="speak-example"
        value={props.card.id}
        className="play-line"
        label={`${t(active ? "pauseAudio" : "playAudio")}: ${props.card.front}`}
        pressed={active}
      >
        {active ? <Pause size={18} /> : <Play size={18} />}
      </Button>
      <div>
        <ol className="word-glosses" aria-label={t("wordByWord")}>
          {words.map((word, index) => (
            <li key={index} className={`word-chunk gloss-${(index % 5) + 1}`}>
              <span lang="ja">{parts[index]?.map(ruby)}</span>
              <span lang="en">{word.en}</span>
            </li>
          ))}
        </ol>
        <p className="grammar-direct" lang="en">
          {answerContent(props.card).direct}
        </p>
      </div>
    </li>
  );
}
function ruby(segment: RubySegment, index: number) {
  return segment.reading ? (
    <ruby key={index}>
      {segment.base}
      <rp>(</rp>
      <rt>{segment.reading}</rt>
      <rp>)</rp>
    </ruby>
  ) : (
    segment.base
  );
}
