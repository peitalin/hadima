import { answerContent, wordGlosses } from "./card-content";
import type { Card, Progress } from "./model";

// A Speak line tells the learner what to say. It makes a conversation card:
// somebody says the prompt, and the learner answers aloud in Japanese.
export function speakingCue(card: Pick<Card, "back">): string {
  return /^\*\*Speak:\*\*\s*([^\n]+)/m.exec(card.back)?.[1]?.trim() ?? "";
}

// A sentence that the learner reads well is ready for speech: the app shows
// its direct translation, and the learner says the Japanese. A word such as
// 電話する and a pattern with a gap (〜) are no sentences, and a long test question
// is too long to say.
const longestSentence = 32;
const knownDays = 7;
export function readyToSay(card: Card, progress: Progress): boolean {
  return (
    card.status === "active" &&
    card.kind === "recognition" &&
    card.promptLanguage === "ja" &&
    card.answerLanguage === "en" &&
    progress.schedule.state === "review" &&
    progress.schedule.stability >= knownDays &&
    card.front.length <= longestSentence &&
    /^[^\n〜~/／]+[。？！]$/.test(card.front) &&
    answerContent(card).direct !== "" &&
    wordGlosses(card).length > 1
  );
}
