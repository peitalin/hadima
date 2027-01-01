import type {
  CardId,
  Collection,
  Progress,
  StudyItem,
  StudyResponse,
} from "../domain/model";
import { initialProgress, previewProgress } from "../domain/scheduler";
import { readyToSay, speakingCue } from "../domain/speaking";
import {
  sessionSize,
  shuffle,
  sortStudy,
  type StudyCandidate,
} from "./service";

type SpeakingCandidate = StudyCandidate & { sentence: boolean };

// The queue of the Speak mode, from every deck. Due items come first. The rest
// of the session alternates new conversation cards with new sentences that the
// learner reads well.
export function speakingSession(
  collection: Collection,
  now: number,
): StudyResponse {
  const progressByCard = new Map<CardId, Progress>();
  for (const progress of collection.progress)
    progressByCard.set(progress.cardId, progress);
  const spoken = new Map<CardId, Progress>();
  for (const entry of collection.speaking)
    spoken.set(entry.cardId, entry.progress);
  const due: SpeakingCandidate[] = [];
  const conversations: SpeakingCandidate[] = [];
  const sentences: SpeakingCandidate[] = [];
  for (const card of collection.cards) {
    const reading = progressByCard.get(card.id);
    if (card.status !== "active" || !reading) continue;
    const sentence = speakingCue(card) === "";
    const started = spoken.get(card.id);
    // A sentence that the learner started to say stays, also if its reading
    // schedule starts again.
    if (sentence && !started && !readyToSay(card, reading)) continue;
    const progress = sentence
      ? (started ?? initialProgress(card.id, now))
      : reading;
    const candidate = { card, progress, sentence };
    if (progress.schedule.state !== "new") {
      if (progress.schedule.due <= now) due.push(candidate);
    } else if (sentence) sentences.push(candidate);
    else conversations.push(candidate);
  }
  due.sort(sortStudy);
  conversations.sort(sortStudy);
  // Cards that follow each other in a deck drill one pattern, so mix them.
  shuffle(sentences);
  const items: StudyItem[] = [];
  for (const candidate of [...due, ...alternate(conversations, sentences)]) {
    if (items.length === sessionSize) break;
    items.push({
      card: candidate.card,
      progress: candidate.progress,
      previews: previewProgress(candidate.progress, now),
      ...(candidate.sentence ? { speaking: true as const } : {}),
    });
  }
  return {
    items,
    totalDue: due.length,
    newAvailable: conversations.length + sentences.length,
    revision: collection.revision,
  };
}
function alternate<T>(left: T[], right: T[]): T[] {
  const mixed: T[] = [];
  for (let index = 0; index < Math.max(left.length, right.length); index++)
    for (const item of [left[index], right[index]])
      if (item !== undefined) mixed.push(item);
  return mixed;
}
