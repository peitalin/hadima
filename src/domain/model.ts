import { z } from "zod";

export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export function assertNever(value: never): never {
  throw new Error(`Unreachable state: ${String(value)}`);
}

export const identitySchema = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/);
export const cardIdSchema = identitySchema.brand<"CardId">();
export const deckIdSchema = identitySchema.brand<"DeckId">();
export const operationIdSchema = z.uuid().brand<"OperationId">();
export const mediaIdSchema = z
  .string()
  .regex(/^[a-f0-9]{64}$/)
  .brand<"MediaId">();
export type CardId = z.infer<typeof cardIdSchema>;
export type DeckId = z.infer<typeof deckIdSchema>;
export type OperationId = z.infer<typeof operationIdSchema>;
export type MediaId = z.infer<typeof mediaIdSchema>;
export const languageSchema = z.enum(["ja", "en", "fr"]);
export const localeSchema = z.enum(["en", "fr"]);
export const ratingSchema = z.enum(["again", "hard", "good", "easy"]);
export type Language = z.infer<typeof languageSchema>;
export type Locale = z.infer<typeof localeSchema>;
export type RecallRating = z.infer<typeof ratingSchema>;
export const ratings = ratingSchema.options;
export const epochSchema = z.number().int().nonnegative();

export const recordingSchema = z.strictObject({
  language: z.enum(["ja", "en"]),
  mediaId: mediaIdSchema,
});
export type Recording = z.infer<typeof recordingSchema>;
const cardFields = {
  id: cardIdSchema,
  deckId: deckIdSchema,
  front: z.string().min(1).max(16000),
  back: z.string().min(1).max(16000),
  promptLanguage: languageSchema,
  answerLanguage: languageSchema,
  recordings: z.array(recordingSchema).max(2),
  images: z
    .array(
      z.strictObject({
        reference: z.string().min(1).max(500),
        mediaId: mediaIdSchema,
      }),
    )
    .max(30),
  sourcePath: z.string().min(1).max(500),
  sourceLine: z.number().int().positive(),
  contentRevision: z.string().regex(/^[a-f0-9]{64}$/),
  status: z.enum(["active", "archived"]),
};
const recognitionSchema = z
  .strictObject({
    ...cardFields,
    kind: z.literal("recognition"),
  })
  .brand<"RecognitionCard">();
const productionSchema = z
  .strictObject({
    ...cardFields,
    kind: z.literal("production"),
  })
  .brand<"ProductionCard">();
const listeningSchema = z
  .strictObject({
    ...cardFields,
    kind: z.literal("listening"),
    // An uploaded prompt recording. Without one, a Japanese listening card
    // plays its cached recording or the device voice.
    promptAudio: recordingSchema.optional(),
  })
  .brand<"ListeningCard">();
export const cardSchema = z.discriminatedUnion("kind", [
  recognitionSchema,
  productionSchema,
  listeningSchema,
]);
export type Card =
  | (z.infer<typeof recognitionSchema> & { promptAudio?: never })
  | (z.infer<typeof productionSchema> & { promptAudio?: never })
  | z.infer<typeof listeningSchema>;

export const deckSchema = z.strictObject({
  id: deckIdSchema,
  title: z.string().min(1).max(200),
  parent: z.union([
    z.strictObject({ kind: z.literal("root") }),
    z.strictObject({ kind: z.literal("child"), deckId: deckIdSchema }),
  ]),
  tags: z.array(z.string().min(1).max(60)).max(30),
  mediaPaths: z.array(
    z.strictObject({ path: z.string(), mediaId: mediaIdSchema }),
  ),
  sourcePath: z.string().min(1).max(500),
  source: z.string().max(250000),
  revision: z.string().regex(/^[a-f0-9]{64}$/),
});
export type Deck = z.infer<typeof deckSchema>;

const scheduleFields = {
  due: epochSchema,
  stability: z.number().nonnegative(),
  difficulty: z.number().nonnegative(),
  scheduledDays: z.number().nonnegative(),
  learningStep: z.number().int().nonnegative(),
  lapses: z.number().int().nonnegative(),
};
const newScheduleSchema = z.strictObject({
  ...scheduleFields,
  state: z.literal("new"),
  repetitions: z.literal(0),
});
const learnedScheduleSchema = z.strictObject({
  ...scheduleFields,
  state: z.enum(["learning", "review", "relearning"]),
  repetitions: z.number().int().positive(),
  lastReview: epochSchema,
});
export const scheduleSchema = z.discriminatedUnion("state", [
  newScheduleSchema,
  learnedScheduleSchema,
]);
export type Schedule =
  | (z.infer<typeof newScheduleSchema> & { lastReview?: never })
  | z.infer<typeof learnedScheduleSchema>;
export const progressSchema = z.strictObject({
  cardId: cardIdSchema,
  version: z.number().int().nonnegative(),
  schedule: scheduleSchema,
});
export type Progress = Omit<z.infer<typeof progressSchema>, "schedule"> & {
  schedule: Schedule;
};

export const outcomeSchema = z.enum([
  "correct",
  "minor_issue",
  "partially_correct",
  "incorrect",
]);
export type Outcome = z.infer<typeof outcomeSchema>;
export const correctionSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("none") }),
  z.strictObject({ kind: z.literal("corrected"), outcome: outcomeSchema }),
]);
export type AssessmentCorrection = z.infer<typeof correctionSchema>;
// The answer key checks a multiple-choice answer. Learners rate a typed
// answer themselves, so it stays unchecked.
const currentEvaluationSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("classified"), outcome: outcomeSchema }),
  z.strictObject({ kind: z.literal("unchecked") }),
]);
// Attempts saved before the AI evaluator was removed hold its evidence, and
// a typed answer could be pending, need review, or have no evaluator. Read
// them in the current form.
function normalizeStoredEvaluation(value: unknown): unknown {
  if (typeof value !== "object" || value === null || !("kind" in value))
    return value;
  if (value.kind === "classified" && "outcome" in value)
    return { kind: "classified", outcome: value.outcome };
  if (
    value.kind === "pending" ||
    value.kind === "needs-review" ||
    value.kind === "unavailable"
  )
    return { kind: "unchecked" };
  return value;
}
export const evaluationSchema = z.preprocess(
  normalizeStoredEvaluation,
  currentEvaluationSchema,
);
export type Evaluation = z.infer<typeof evaluationSchema>;
export const attemptSchema = z.strictObject({
  id: operationIdSchema,
  cardId: cardIdSchema,
  content: cardSchema,
  contentRevision: z.string(),
  progressVersion: z.number().int().nonnegative(),
  submittedText: z.string().min(1).max(4000),
  createdAt: epochSchema,
  rubricVersion: z.enum(["meaning-v1", "choice-v1"]),
  evaluation: evaluationSchema,
});
export type AnswerAttempt = z.infer<typeof attemptSchema>;

const reviewFields = {
  id: operationIdSchema,
  cardId: cardIdSchema,
  rating: ratingSchema,
  expectedVersion: z.number().int().nonnegative(),
  contentRevision: z.string().regex(/^[a-f0-9]{64}$/),
};
export const reviewInputSchema = z.discriminatedUnion("kind", [
  z
    .strictObject({ ...reviewFields, kind: z.literal("self-rated") })
    .brand<"SelfRatedReview">(),
  z
    .strictObject({
      ...reviewFields,
      kind: z.literal("evaluated"),
      attemptId: operationIdSchema,
      assessment: outcomeSchema,
      correction: correctionSchema,
    })
    .brand<"EvaluatedReview">(),
]);
export type ReviewInput =
  | (Extract<z.infer<typeof reviewInputSchema>, { kind: "self-rated" }> & {
      attemptId?: never;
      assessment?: never;
      correction?: never;
    })
  | Extract<z.infer<typeof reviewInputSchema>, { kind: "evaluated" }>;
// A speaking review of a sentence moves its speaking schedule only.
export const speakingInputSchema = z.strictObject(reviewFields);
export type SpeakingInput = z.infer<typeof speakingInputSchema>;
export const speakingSchema = z.strictObject({
  cardId: cardIdSchema,
  // The latest review. A retry of it returns this entry.
  reviewId: operationIdSchema,
  rating: ratingSchema,
  progress: progressSchema,
});
export type Speaking = z.infer<typeof speakingSchema>;
export const reviewSchema = z.strictObject({
  input: reviewInputSchema,
  reviewedAt: epochSchema,
  content: cardSchema,
  before: progressSchema,
  after: progressSchema,
  schedulerConfigId: z.literal("fsrs-5.4.2-default-v1"),
});
export type Review = Omit<
  z.infer<typeof reviewSchema>,
  "input" | "content" | "before" | "after"
> & { input: ReviewInput; content: Card; before: Progress; after: Progress };

export function validTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
export const themeIdSchema = identitySchema.brand<"ThemeId">();
export type ThemeId = z.infer<typeof themeIdSchema>;
export const chartAccentIdSchema = identitySchema.brand<"ChartAccentId">();
export type ChartAccentId = z.infer<typeof chartAccentIdSchema>;
function normalizeStoredSettings(value: unknown): unknown {
  if (typeof value === "object" && value !== null && "dailyNewLimit" in value) {
    const { dailyNewLimit, ...settings } = value;
    return settings;
  }
  return value;
}
export const settingsSchema = z.preprocess(
  normalizeStoredSettings,
  z.strictObject({
    version: z.number().int().nonnegative(),
    locale: localeSchema,
    themeId: themeIdSchema,
    // Null uses the chart accent of the theme.
    chartAccentId: chartAccentIdSchema.nullable().default(null),
    timezone: z.string().refine(validTimezone),
    favoriteCardIds: z.array(cardIdSchema).max(10000).default([]),
  }),
);
export type Settings = z.infer<typeof settingsSchema>;
export const mediaSchema = z.strictObject({
  id: mediaIdSchema,
  contentType: z.enum([
    "audio/mpeg",
    "audio/wav",
    "audio/mp4",
    "image/png",
    "image/jpeg",
    "image/webp",
  ]),
  size: z.number().int().positive().max(4_000_000),
});
export type Media = z.infer<typeof mediaSchema>;
export const schedulerConfigSchema = z.strictObject({
  id: z.literal("fsrs-5.4.2-default-v1"),
  library: z.literal("ts-fsrs@5.4.2"),
  retention: z.literal(0.9),
  parameters: z.array(z.number()),
  learningSteps: z.array(z.string()),
  relearningSteps: z.array(z.string()),
});
export type SchedulerConfig = z.infer<typeof schedulerConfigSchema>;
export const collectionSchema = z.strictObject({
  revision: z.number().int().nonnegative(),
  contentRevision: z.number().int().nonnegative(),
  settings: settingsSchema,
  decks: z.array(deckSchema),
  cards: z.array(cardSchema),
  progress: z.array(progressSchema),
  reviews: z.array(reviewSchema),
  attempts: z.array(attemptSchema),
  // A backup made before the Speak mode has none.
  speaking: z.array(speakingSchema).default([]),
  media: z.array(mediaSchema),
  schedulerConfig: schedulerConfigSchema,
});
export type Collection = z.infer<typeof collectionSchema>;
export const snapshotSchema = collectionSchema
  .omit({ reviews: true, attempts: true, speaking: true })
  .extend({
    // Only a learner on the list may import decks or restore a backup.
    canImport: z.boolean().default(true),
  });
export type Snapshot = z.infer<typeof snapshotSchema>;
export const studyModeSchema = z.enum([
  "scheduled",
  "all",
  "hard",
  "new",
  "favorites",
  "speak",
]);
export const studyFiltersSchema = z.object({
  category: z.string().min(1).max(200).nullable(),
  shuffle: z.boolean(),
});
export type StudyFilters = z.infer<typeof studyFiltersSchema>;
export type StudyMode = z.infer<typeof studyModeSchema>;

export const studyItemSchema = z.strictObject({
  card: cardSchema,
  progress: progressSchema,
  previews: z.strictObject({
    again: progressSchema,
    hard: progressSchema,
    good: progressSchema,
    easy: progressSchema,
  }),
  // The progress is the speaking schedule of a sentence, not its own.
  speaking: z.literal(true).optional(),
});
export type StudyItem = z.infer<typeof studyItemSchema>;
export const studyResponseSchema = z.strictObject({
  items: z.array(studyItemSchema),
  totalDue: z.number().int().nonnegative(),
  newAvailable: z.number().int().nonnegative(),
  revision: z.number().int().nonnegative(),
});
export type StudyResponse = z.infer<typeof studyResponseSchema>;

// The Progress page. Days and weeks use the collection's time zone, and weeks
// start on Monday. A "scheduled" review is a review of a due card in the
// review state: the reviews that the 90% retention target is about.
const countSchema = z.number().int().nonnegative();
const shareSchema = z.number().min(0).max(1);
export const progressReportSchema = z.strictObject({
  today: z.iso.date(),
  // From the Monday 53 weeks before this week, to today: 53 columns of a
  // year's calendar, with at least 365 days.
  days: z.array(z.strictObject({ date: z.iso.date(), reviews: countSchema })),
  streak: z.strictObject({
    current: countSchema,
    longest: countSchema,
    longestFrom: z.iso.date().nullable(),
    longestTo: z.iso.date().nullable(),
  }),
  weeks: z
    .array(
      z.strictObject({
        start: z.iso.date(),
        reviews: countSchema,
        // An estimate from the gaps between review times.
        seconds: countSchema,
        newCards: countSchema,
        scheduled: countSchema,
        recalled: countSchema,
        // At the end of the week: the sum of each card's chance of recall,
        // the cards with an interval of 21 days or more, and the cards seen.
        wouldRecall: z.number().nonnegative(),
        longTerm: countSchema,
        learned: countSchema,
      }),
    )
    .length(52),
  lessons: z.array(
    z.strictObject({
      deckId: deckIdSchema,
      cards: countSchema,
      seen: countSchema,
      started: z.iso.date().nullable(),
      // The day each card had been recalled once.
      learned: z.iso.date().nullable(),
      // The mean FSRS difficulty (1 to 10) of the cards seen.
      difficulty: z.number().nullable(),
      // Recall in the first and the last scheduled reviews of the lesson,
      // and the number of reviews in each of the two windows.
      recallWindow: countSchema,
      recallFirst: shareSchema.nullable(),
      recallLast: shareSchema.nullable(),
    }),
  ),
});
export type ProgressReport = z.infer<typeof progressReportSchema>;

export const sourceFileSchema = z.strictObject({
  path: z.string().min(1).max(500),
  content: z.string().max(250000),
});
export const uploadedMediaSchema = z.strictObject({
  path: z.string().min(1).max(500),
  contentType: mediaSchema.shape.contentType,
  base64: z.base64().min(1).max(5_400_000),
});
export const importInputSchema = z.strictObject({
  files: z.array(sourceFileSchema).min(1).max(20),
  media: z.array(uploadedMediaSchema).max(30),
});
export type ImportInput = z.infer<typeof importInputSchema>;
export const importApplySchema = z.strictObject({
  input: importInputSchema,
  expectedContentRevision: z.number().int().nonnegative(),
});
export const importChangeSchema = z.strictObject({
  cardId: cardIdSchema,
  kind: z.enum(["add", "edit", "move", "archive", "reactivate", "unchanged"]),
});
export const importPreviewSchema = z.strictObject({
  contentRevision: z.number().int().nonnegative(),
  decks: z.array(deckSchema),
  cards: z.array(cardSchema),
  changes: z.array(importChangeSchema),
});
export type ImportPreview = z.infer<typeof importPreviewSchema>;
export const answerModeSchema = z.enum(["typed", "choice"]);
export type AnswerMode = z.infer<typeof answerModeSchema>;
export const attemptInputSchema = z.strictObject({
  answerMode: answerModeSchema.default("typed"),
  id: operationIdSchema,
  cardId: cardIdSchema,
  contentRevision: z.string(),
  expectedVersion: z.number().int().nonnegative(),
  answer: z.string().trim().min(1).max(4000),
});
export type AttemptInput = z.infer<typeof attemptInputSchema>;
export const backupSchema = z.strictObject({
  format: z.literal("hadimar-v1"),
  exportedAt: epochSchema,
  collection: collectionSchema,
  mediaFiles: z.array(
    z.strictObject({
      id: mediaIdSchema,
      base64: z.base64().min(1).max(5_400_000),
    }),
  ),
});
export type Backup = z.infer<typeof backupSchema>;
export const restoreInputSchema = z.strictObject({
  backup: backupSchema,
  expectedRevision: z.number().int().nonnegative(),
});
export const apiErrorSchema = z.strictObject({
  error: z.strictObject({ code: z.string(), details: z.array(z.string()) }),
});

export function newOperationId(): OperationId {
  return operationIdSchema.parse(crypto.randomUUID());
}
