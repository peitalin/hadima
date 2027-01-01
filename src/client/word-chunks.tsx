import { Pause, Play } from "lucide-react";
import { wordGlosses, type WordGloss } from "../domain/card-content";
import type { Card } from "../domain/model";
import { annotatedParts, type RubySegment } from "./furigana";
import { t } from "./i18n";
import * as store from "./store";
import { Button } from "./ui/button";

// Each Japanese chunk sits above its English meaning, and both take the
// chunk's colour, so the learner can match them by place and by colour. The
// round button plays the whole line; a chunk plays only its own words. The
// chunks split a Japanese answer, or else the prompt. They need furigana only
// if the prompt above them does not show it.
export function WordChunks(props: {
  state: store.AppState;
  card: Card;
  furigana?: boolean;
}) {
  const words = wordGlosses(props.card);
  if (words.length === 0) return null;
  const audio = props.state.audio;
  const answer = props.card.answerLanguage === "ja";
  const id = answer
    ? store.answerSpeechId(props.card)
    : store.promptSpeechId(props.card);
  const line = audio.kind !== "idle" && audio.id === id;
  const parts = props.furigana
    ? annotatedParts(
        props.card,
        words.map((word) => word.ja),
      )
    : [];
  return (
    <div className="word-line">
      <Button
        action={answer ? "speak-answer" : "speak-prompt"}
        className="play-line"
        label={t(line ? "pauseAudio" : "playAudio")}
        pressed={line}
      >
        {line ? <Pause size={18} /> : <Play size={18} />}
      </Button>
      <ol className="word-glosses" aria-label={t("wordByWord")}>
        {words.map((word, index) =>
          wordChunk(props.state, props.card, word, parts[index], index),
        )}
      </ol>
    </div>
  );
}
function wordChunk(
  state: store.AppState,
  card: Card,
  word: WordGloss,
  part: RubySegment[] | undefined,
  index: number,
) {
  const id = store.wordSpeechId(card, index);
  const active = state.audio.kind !== "idle" && state.audio.id === id;
  return (
    <li key={index}>
      <Button
        action="speak-word"
        value={String(index)}
        className={`word-chunk gloss-${(index % 5) + 1}`}
        label={`${word.ja}, ${word.en}`}
        pressed={active}
      >
        <span lang="ja">{part ? part.map(ruby) : word.ja}</span>
        <span lang="en">{word.en}</span>
      </Button>
    </li>
  );
}
export function ruby(segment: RubySegment, index: number) {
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
