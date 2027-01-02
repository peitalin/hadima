import { Mic, Pause, Square, Volume2 } from "lucide-react";
import { answerContent } from "../domain/card-content";
import type { Card } from "../domain/model";
import { speakingCue } from "../domain/speaking";
import { CardMarkdown } from "./card-markdown";
import { t } from "./i18n";
import { canRecord } from "./recorder";
import * as store from "./store";
import { Button } from "./ui/button";

// The learner speaks before any Japanese shows. A conversation card says what
// to answer, and a known sentence shows its direct translation.
export function speakPrompt(card: Card): string {
  return speakingCue(card) || answerContent(card).direct;
}

// Below the prompt: the line that somebody said, on request and after the
// answer, or the usual English of a known sentence.
export function SpeakLine(props: { card: Card; shown: boolean }) {
  const card = props.card;
  if (!speakingCue(card))
    return (
      <div className="speak-line answer-second" lang="en">
        <CardMarkdown card={card} text={answerContent(card).reference} />
      </div>
    );
  return props.shown ? (
    <div className="speak-line heard-line" lang={card.promptLanguage}>
      <CardMarkdown card={card} text={card.front} />
    </div>
  ) : (
    <Button action="reading" className="speak-line text-button">
      {t("showHeard")}
    </Button>
  );
}

export function SpeakArea(props: {
  state: store.AppState;
  card: Card;
  stale: boolean;
}) {
  const state = props.state;
  const quiet =
    state.audio.kind === "idle" && store.currentVoice(state).kind === "idle";
  return (
    <div className="answer-area speak-area">
      <div className="speak-head">
        <p className="speak-label">
          {t(speakingCue(props.card) ? "answerAloud" : "sayInJapanese")}
        </p>
        <Button action="stop-speaking" className="text-button">
          {t("cannotSpeak")}
        </Button>
      </div>
      {/* Five seconds to start, from the end of the line that somebody said.
          Nothing happens at the end: it only asks for a quick start. */}
      <span className="speak-timer" aria-hidden="true">
        {quiet && <span key={props.card.id} />}
      </span>
      <div className="actions">
        <VoiceButtons state={state} />
        <Button action="reveal" className="primary" disabled={props.stale}>
          {t("reveal")}
          <kbd aria-hidden="true">↵</kbd>
        </Button>
      </div>
    </div>
  );
}

// The learner compares their own voice with the natural voice of the answer.
export function VoiceButtons(props: { state: store.AppState }) {
  const voice = store.currentVoice(props.state);
  if (!canRecord()) return null;
  const recording = voice.kind === "recording";
  const audio = props.state.audio;
  const playing = audio.kind !== "idle" && audio.id === store.voiceId;
  return (
    <div className="voice-buttons">
      <Button
        action="record"
        className={`secondary record-button${recording ? " recording" : ""}`}
        pressed={recording}
        disabled={voice.kind === "starting"}
      >
        {recording ? (
          <Square size={15} fill="currentColor" aria-hidden="true" />
        ) : (
          <Mic size={17} aria-hidden="true" />
        )}
        {t(recording ? "stopRecording" : "record")}
      </Button>
      {voice.kind === "ready" && (
        <Button action="play-voice" className="secondary" pressed={playing}>
          {playing ? (
            <Pause size={17} aria-hidden="true" />
          ) : (
            <Volume2 size={17} aria-hidden="true" />
          )}
          {t("yourVoice")}
        </Button>
      )}
    </div>
  );
}
