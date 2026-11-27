import {
  createEmptyCard,
  forgetting_curve,
  fsrs,
  generatorParameters,
  Rating,
  State,
  type Card as FsrsCard,
} from "ts-fsrs";
import {
  assertNever,
  progressSchema,
  schedulerConfigSchema,
  type CardId,
  type Progress,
  type RecallRating,
  type Schedule,
  type StudyItem,
} from "./model";

const parameters = generatorParameters({ request_retention: 0.9 });
const scheduler = fsrs(parameters);
export const schedulerConfig = schedulerConfigSchema.parse({
  id: "fsrs-5.4.2-default-v1",
  library: "ts-fsrs@5.4.2",
  retention: 0.9,
  parameters: parameters.w,
  learningSteps: parameters.learning_steps,
  relearningSteps: parameters.relearning_steps,
});

// The chance of recall at `now`, from the ts-fsrs forgetting curve and the
// scheduler's own parameters. Like get_retrievability, it counts whole days.
// It skips the Card conversion, because progress reports call it often.
export function retrievability(schedule: Schedule, now: number): number {
  if (schedule.state === "new" || schedule.stability <= 0) return 0;
  const days = Math.max(
    0,
    Math.floor((now - schedule.lastReview) / 86_400_000),
  );
  return forgetting_curve(parameters.w, days, schedule.stability);
}

export function initialProgress(cardId: CardId, now: number): Progress {
  return decodeSchedule(cardId, 0, createEmptyCard(new Date(now)));
}

function fsrsState(schedule: Schedule): State {
  switch (schedule.state) {
    case "new":
      return State.New;
    case "learning":
      return State.Learning;
    case "review":
      return State.Review;
    case "relearning":
      return State.Relearning;
    default:
      return assertNever(schedule);
  }
}

function encodeSchedule(schedule: Schedule): FsrsCard {
  const card: FsrsCard = {
    due: new Date(schedule.due),
    stability: schedule.stability,
    difficulty: schedule.difficulty,
    elapsed_days: 0,
    scheduled_days: schedule.scheduledDays,
    learning_steps: schedule.learningStep,
    reps: schedule.repetitions,
    lapses: schedule.lapses,
    state: fsrsState(schedule),
  };
  if (schedule.state !== "new")
    card.last_review = new Date(schedule.lastReview);
  return card;
}

function decodeSchedule(
  cardId: CardId,
  version: number,
  card: FsrsCard,
): Progress {
  const raw: Record<string, unknown> = {
    due: card.due.getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    scheduledDays: card.scheduled_days,
    learningStep: card.learning_steps,
    repetitions: card.reps,
    lapses: card.lapses,
  };
  switch (card.state) {
    case State.New:
      raw.state = "new";
      break;
    case State.Learning:
      raw.state = "learning";
      break;
    case State.Review:
      raw.state = "review";
      break;
    case State.Relearning:
      raw.state = "relearning";
      break;
    default:
      assertNever(card.state);
  }
  if (card.state !== State.New) {
    if (!card.last_review)
      throw new Error("FSRS returned an incomplete schedule");
    raw.lastReview = card.last_review.getTime();
  }
  return progressSchema.parse({ cardId, version, schedule: raw });
}

function fsrsRating(
  rating: RecallRating,
): Rating.Again | Rating.Hard | Rating.Good | Rating.Easy {
  switch (rating) {
    case "again":
      return Rating.Again;
    case "hard":
      return Rating.Hard;
    case "good":
      return Rating.Good;
    case "easy":
      return Rating.Easy;
    default:
      return assertNever(rating);
  }
}

export function advance(
  progress: Progress,
  rating: RecallRating,
  now: number,
): Progress {
  return decodeSchedule(
    progress.cardId,
    progress.version + 1,
    scheduler.next(
      encodeSchedule(progress.schedule),
      new Date(now),
      fsrsRating(rating),
    ).card,
  );
}

export function previewProgress(
  progress: Progress,
  now: number,
): StudyItem["previews"] {
  return {
    again: advance(progress, "again", now),
    hard: advance(progress, "hard", now),
    good: advance(progress, "good", now),
    easy: advance(progress, "easy", now),
  };
}
