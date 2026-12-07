import type { Card, Progress, ReviewInput, Schedule } from "./model";

declare const card: Extract<Card, { kind: "recognition" }>;
declare const listening: Extract<Card, { kind: "listening" }>;
declare const schedule: Extract<Schedule, { state: "new" }>;
declare const progress: Progress;
declare const selfRated: Extract<ReviewInput, { kind: "self-rated" }>;

// @ts-expect-error A recognition card cannot have listening-only audio.
const invalidCard: Card = { ...card, promptAudio: listening.promptAudio };
// @ts-expect-error A validated recognition card cannot change its kind.
const missingAudio: Card = { ...card, kind: "listening" };
// @ts-expect-error A direct assertion cannot change a validated card branch.
const invalidCast = { ...card, kind: "listening" } as Card;
// @ts-expect-error A new schedule cannot have a previous review date.
const invalidSchedule: Schedule = { ...schedule, lastReview: 1 };
const invalidProgress: Progress = {
  ...progress,
  // @ts-expect-error Progress preserves the schedule's forbidden fields.
  schedule: { ...schedule, lastReview: 1 },
};
// @ts-expect-error Self-rated reviews cannot claim a machine assessment.
const invalidReview: ReviewInput = { ...selfRated, assessment: "correct" };
// @ts-expect-error An evaluated review requires an associated answer attempt.
const missingAttempt: ReviewInput = {
  ...selfRated,
  kind: "evaluated",
  assessment: "correct",
};

void invalidCard;
void missingAudio;
void invalidCast;
void invalidSchedule;
void invalidProgress;
void invalidReview;
void missingAttempt;
