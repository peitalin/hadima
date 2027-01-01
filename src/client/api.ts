import { z } from "zod";
import {
  apiErrorSchema,
  attemptSchema,
  backupSchema,
  importPreviewSchema,
  progressReportSchema,
  reviewSchema,
  settingsSchema,
  snapshotSchema,
  studyResponseSchema,
  speakingSchema,
  type SpeakingInput,
  type AttemptInput,
  type ImportInput,
  type ReviewInput,
  type Settings,
  type StudyMode,
  type StudyFilters,
  type DeckId,
} from "../domain/model";

const configuredUrl: unknown = import.meta.env.VITE_API_URL;
export const apiUrl =
  typeof configuredUrl === "string" && configuredUrl
    ? configuredUrl.replace(/\/$/, "")
    : "http://127.0.0.1:8787";

export class ApiFailure extends Error {
  constructor(
    public readonly code: string,
    public readonly details: string[],
    public readonly status: number,
  ) {
    super(code);
  }
}

export async function request<T>(
  path: string,
  schema: z.ZodType<T>,
  method = "GET",
  body: unknown = null,
): Promise<T> {
  const headers = new Headers();
  if (body !== null) headers.set("Content-Type", "application/json");
  let response: Response;
  try {
    response = await fetch(`${apiUrl}/api${path}`, {
      method,
      headers,
      credentials: "include",
      body: body === null ? null : JSON.stringify(body),
    });
  } catch {
    throw new ApiFailure("connection-failed", [], 0);
  }
  const raw: unknown = await response.json().catch(invalidJson);
  if (!response.ok) {
    const parsed = apiErrorSchema.safeParse(raw);
    if (parsed.success)
      throw new ApiFailure(
        parsed.data.error.code,
        parsed.data.error.details,
        response.status,
      );
    throw new ApiFailure(
      response.status === 401 ? "unauthorized" : "server-error",
      [],
      response.status,
    );
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new ApiFailure("invalid-response", [], 502);
  return parsed.data;
}
function invalidJson(): null {
  return null;
}

// Cloudflare Access answers an expired sign-in with a redirect to its login
// page. A normal request cannot follow it, so it fails like a lost connection.
export async function signInExpired(): Promise<boolean> {
  try {
    const response = await fetch(`${apiUrl}/api/health`, {
      credentials: "include",
      cache: "no-store",
      redirect: "manual",
    });
    return response.type === "opaqueredirect" || response.status === 401;
  } catch {
    return false;
  }
}
// A recording that does not exist has its own code, because only then may the
// device voice read the text.
export async function loadRecording(url: string): Promise<Blob> {
  let response: Response;
  try {
    response = await fetch(url, { credentials: "include" });
    // The app page came instead of the recording, and the browser can keep it
    // for a year. Ask the server again.
    if (response.ok && !isAudio(response))
      response = await fetch(url, { credentials: "include", cache: "reload" });
  } catch {
    throw new ApiFailure("connection-failed", [], 0);
  }
  if (response.ok && isAudio(response)) return response.blob();
  if (response.status === 401)
    throw new ApiFailure("connection-failed", [], 401);
  throw new ApiFailure(
    response.ok || response.status === 404
      ? "recording-missing"
      : "audio-failed",
    [],
    response.status,
  );
}
function isAudio(response: Response): boolean {
  return response.headers.get("content-type")?.startsWith("audio/") ?? false;
}

export async function syncSnapshot(revision: number | null) {
  const headers = new Headers();
  if (revision !== null)
    headers.set("If-None-Match", `"collection-${revision}"`);
  const response = await fetch(`${apiUrl}/api/sync`, {
    credentials: "include",
    headers,
  });
  if (response.status === 304) return null;
  const raw: unknown = await response.json().catch(invalidJson);
  if (!response.ok) {
    const error = apiErrorSchema.safeParse(raw);
    throw new ApiFailure(
      error.success ? error.data.error.code : "server-error",
      error.success ? error.data.error.details : [],
      response.status,
    );
  }
  return snapshotSchema.parse(raw);
}
export function getStudy(
  deck: DeckId | null,
  mode: StudyMode,
  filters: StudyFilters,
) {
  return request(
    `/study?mode=${mode}${deck === null ? "" : `&deck=${encodeURIComponent(deck)}`}&shuffle=${filters.shuffle}${filters.category === null ? "" : `&category=${encodeURIComponent(filters.category)}`}`,
    studyResponseSchema,
  );
}
export function getProgress(deck: DeckId | null) {
  return request(
    `/progress${deck === null ? "" : `?deck=${encodeURIComponent(deck)}`}`,
    progressReportSchema,
  );
}
export function checkAnswer(input: AttemptInput) {
  return request("/answer-attempts", attemptSchema, "POST", input);
}
export function saveReview(input: ReviewInput) {
  return request("/reviews", reviewSchema, "POST", input);
}
export function saveSpeaking(input: SpeakingInput) {
  return request("/speaking", speakingSchema, "POST", input);
}
export function previewImport(input: ImportInput) {
  return request("/import/preview", importPreviewSchema, "POST", input);
}
export function applyImport(
  input: ImportInput,
  expectedContentRevision: number,
) {
  return request("/import/apply", snapshotSchema, "POST", {
    input,
    expectedContentRevision,
  });
}
export function saveSettings(settings: Settings) {
  return request("/settings", settingsSchema, "PUT", settings);
}
export function exportBackup() {
  return request("/export", backupSchema);
}
export function restoreBackup(
  backup: z.infer<typeof backupSchema>,
  expectedRevision: number,
) {
  return request("/restore", snapshotSchema, "POST", {
    backup,
    expectedRevision,
  });
}
export const historySchema = z.strictObject({
  reviews: z.array(reviewSchema),
  attempts: z.array(attemptSchema),
});
export const statsSchema = z.strictObject({
  activity: z
    .array(
      z.strictObject({
        date: z.iso.date(),
        count: z.number().int().nonnegative(),
      }),
    )
    .length(7),
  reviews: z.number(),
  successful: z.number(),
  ratings: z.strictObject({
    again: z.number(),
    hard: z.number(),
    good: z.number(),
    easy: z.number(),
  }),
  due: z.number(),
  newAvailable: z.number(),
  // Cards per deck whose latest rating was Terrible or Hard. An older API
  // omits it.
  struggling: z.record(z.string(), z.number().int().nonnegative()).default({}),
});
