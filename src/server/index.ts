import { z } from "zod";
import {
  attemptInputSchema,
  cardIdSchema,
  deckIdSchema,
  importApplySchema,
  importInputSchema,
  mediaIdSchema,
  operationIdSchema,
  restoreInputSchema,
  reviewInputSchema,
  settingsSchema,
  studyModeSchema,
  studyFiltersSchema,
  type DeckId,
} from "../domain/model";
import { themes } from "../domain/themes";
import { authenticate, allowedOrigins, type Env } from "./auth";
import { ownerFor, readCollection } from "./database";
import { progressReport } from "./progress";
import {
  applyImport,
  createAttempt,
  exportBackup,
  Fault,
  importPreview,
  recoverAttempt,
  reviewActivity,
  restoreBackup,
  strugglingByDeck,
  study,
  studyCard,
  resetProgress,
  submitReview,
  toSnapshot,
  updateSettings,
  type Context,
} from "./service";

function response(value: unknown, status = 200): Response {
  return Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
async function requestJson<T>(
  request: Request,
  schema: z.ZodType<T>,
): Promise<T> {
  if (!request.headers.get("Content-Type")?.startsWith("application/json"))
    throw new Fault(415, "expected-json");
  const reader = request.body?.getReader();
  if (!reader) throw new Fault(400, "invalid-request");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    size += part.value.length;
    if (size > 12_000_000) {
      await reader.cancel();
      throw new Fault(413, "request-too-large");
    }
    chunks.push(part.value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Fault(400, "invalid-request");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success)
    throw new Fault(400, "invalid-request", parsed.error.issues.map(issueText));
  return parsed.data;
}
function issueText(issue: z.core.$ZodIssue): string {
  return `${issue.path.join(".")}: ${issue.message}`;
}
function withCors(result: Response, request: Request, env: Env): Response {
  const headers = new Headers(result.headers);
  const origin = request.headers.get("Origin");
  if (origin && allowedOrigins(env).includes(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Credentials", "true");
    headers.set(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, If-None-Match, Range",
    );
    headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS");
    headers.set(
      "Access-Control-Expose-Headers",
      "ETag, Content-Range, Content-Length",
    );
    headers.append("Vary", "Origin");
  }
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "no-referrer");
  return new Response(result.body, {
    status: result.status,
    statusText: result.statusText,
    headers,
  });
}

async function mediaResponse(
  context: Context,
  request: Request,
  id: string,
): Promise<Response> {
  const parsed = mediaIdSchema.safeParse(id);
  if (!parsed.success) throw new Fault(404, "media-not-found");
  const row = await context.env.DB.prepare(
    "SELECT id FROM media WHERE collection_id=? AND id=?",
  )
    .bind(context.owner.collectionId, parsed.data)
    .first();
  if (!row) throw new Fault(404, "media-not-found");
  const range = request.headers.get("Range");
  if (range && !/^bytes=\d*-\d*$/.test(range))
    throw new Fault(416, "invalid-range");
  const object = await context.env.MEDIA.get(parsed.data, {
    range: request.headers,
  });
  if (!object) throw new Fault(404, "media-not-found");
  const headers = new Headers({
    "Cache-Control": "private, max-age=3600",
    "Accept-Ranges": "bytes",
  });
  object.writeHttpMetadata(headers);
  headers.set("ETag", object.httpEtag);
  if (
    object.range &&
    "offset" in object.range &&
    object.range.length !== undefined
  ) {
    const offset = object.range.offset ?? 0;
    headers.set(
      "Content-Range",
      `bytes ${offset}-${offset + object.range.length - 1}/${object.size}`,
    );
    headers.set("Content-Length", String(object.range.length));
    return new Response(object.body, { status: 206, headers });
  }
  headers.set("Content-Length", String(object.size));
  return new Response(object.body, { headers });
}

// The optional ?deck= of a request. No deck means every deck.
function deckParameter(url: URL): DeckId | null {
  const raw = url.searchParams.get("deck");
  if (!raw) return null;
  const parsed = deckIdSchema.safeParse(raw);
  if (!parsed.success) throw new Fault(400, "invalid-request");
  return parsed.data;
}
async function route(context: Context, request: Request): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  if (request.method === "GET" && path === "/api/health")
    return response({ status: "ready" });
  if (request.method === "GET" && path === "/api/themes")
    return response(themes);
  if (request.method === "GET" && path.startsWith("/api/media/"))
    return mediaResponse(context, request, path.slice("/api/media/".length));
  if (request.method === "POST" && path === "/api/import/preview")
    return response(
      await importPreview(
        context,
        await requestJson(request, importInputSchema),
      ),
    );
  if (request.method === "POST" && path === "/api/import/apply") {
    const input = await requestJson(request, importApplySchema);
    return response(
      await applyImport(context, input.input, input.expectedContentRevision),
    );
  }
  if (request.method === "POST" && path === "/api/reviews")
    return response(
      await submitReview(
        context,
        await requestJson(request, reviewInputSchema),
      ),
    );
  if (request.method === "POST" && path === "/api/answer-attempts")
    return response(
      await createAttempt(
        context,
        await requestJson(request, attemptInputSchema),
      ),
    );
  if (request.method === "POST" && path === "/api/progress/reset") {
    const input = await requestJson(
      request,
      z.strictObject({ expectedRevision: z.number().int().nonnegative() }),
    );
    await resetProgress(context, input.expectedRevision);
    return response({ reset: true });
  }
  if (request.method === "PUT" && path === "/api/settings")
    return response(
      await updateSettings(context, await requestJson(request, settingsSchema)),
    );
  if (request.method === "GET" && path === "/api/export")
    return response(await exportBackup(context));
  if (request.method === "POST" && path === "/api/restore") {
    const input = await requestJson(request, restoreInputSchema);
    return response(
      await restoreBackup(context, input.backup, input.expectedRevision),
    );
  }
  if (request.method !== "GET") throw new Fault(404, "route-not-found");
  const collection = await readCollection(
    context.env.DB,
    context.owner.collectionId,
  );
  if (path === "/api/sync") {
    const etag = `"collection-${collection.revision}"`;
    if (request.headers.get("If-None-Match") === etag)
      return new Response(null, {
        status: 304,
        headers: { ETag: etag, "Cache-Control": "private, no-cache" },
      });
    const result = response(toSnapshot(collection, context));
    result.headers.set("ETag", etag);
    return result;
  }
  if (path === "/api/cards/study")
    return response(
      studyCard(collection, cardIdSchema.parse(url.searchParams.get("card"))),
    );
  if (path === "/api/settings") return response(collection.settings);
  if (path === "/api/decks") return response(collection.decks);
  if (path === "/api/cards") {
    const search = (url.searchParams.get("q") ?? "").toLocaleLowerCase();
    const deck = url.searchParams.get("deck");
    const cards = [];
    for (const card of collection.cards)
      if (
        card.status === "active" &&
        (!deck || card.deckId === deck) &&
        (!search ||
          `${card.front}\n${card.back}`.toLocaleLowerCase().includes(search))
      )
        cards.push(card);
    return response(cards);
  }
  if (path === "/api/progress")
    return response(progressReport(collection, deckParameter(url), Date.now()));
  if (path === "/api/study") {
    const mode = studyModeSchema.safeParse(
      url.searchParams.get("mode") ?? "scheduled",
    );
    if (!mode.success) throw new Fault(400, "invalid-request");
    return response(
      study(
        collection,
        deckParameter(url),
        Date.now(),
        mode.data,
        studyFiltersSchema.parse({
          category: url.searchParams.get("category"),
          shuffle: url.searchParams.get("shuffle") === "true",
        }),
      ),
    );
  }
  if (path.startsWith("/api/answer-attempts/")) {
    const id = operationIdSchema.safeParse(
      path.slice("/api/answer-attempts/".length),
    );
    if (!id.success) throw new Fault(404, "attempt-not-found");
    for (const attempt of collection.attempts)
      if (attempt.id === id.data)
        return response(await recoverAttempt(context, collection, attempt));
    throw new Fault(404, "attempt-not-found");
  }
  const history = /^\/api\/cards\/([^/]+)\/history$/.exec(path);
  if (history) {
    const id = cardIdSchema.parse(history[1]);
    const reviews = [];
    const attempts = [];
    for (const review of collection.reviews)
      if (review.input.cardId === id) reviews.push(review);
    for (const attempt of collection.attempts)
      if (attempt.cardId === id) attempts.push(attempt);
    return response({ reviews, attempts });
  }
  if (path === "/api/stats") {
    let successful = 0;
    const counts = { again: 0, hard: 0, good: 0, easy: 0 };
    for (const review of collection.reviews) {
      counts[review.input.rating]++;
      if (review.input.rating !== "again") successful++;
    }
    const queue = study(collection, null, Date.now(), "scheduled", {
      category: null,
      shuffle: false,
    });
    return response({
      reviews: collection.reviews.length,
      activity: reviewActivity(collection, Date.now()),
      successful,
      ratings: counts,
      due: queue.totalDue,
      newAvailable: queue.newAvailable,
      struggling: strugglingByDeck(collection),
    });
  }
  throw new Fault(404, "route-not-found");
}

async function handle(request: Request, env: Env): Promise<Response> {
  try {
    const origin = request.headers.get("Origin");
    const allowed = allowedOrigins(env);
    if (origin && !allowed.includes(origin))
      throw new Fault(403, "origin-not-allowed");
    if (request.method === "OPTIONS")
      return withCors(new Response(null, { status: 204 }), request, env);
    const auth = await authenticate(request, env);
    if (!auth.ok)
      throw new Fault(auth.error === "unauthorized" ? 401 : 503, auth.error);
    if (
      ["POST", "PUT", "DELETE", "PATCH"].includes(request.method) &&
      !origin &&
      !request.headers.has("Authorization") &&
      auth.value.kind !== "local"
    )
      throw new Fault(403, "origin-required");
    const path = new URL(request.url).pathname;
    if (
      env.APP_ENV === "production" &&
      path !== "/api" &&
      !path.startsWith("/api/")
    ) {
      if (request.method !== "GET" && request.method !== "HEAD")
        throw new Fault(405, "method-not-allowed");
      return env.FRONTEND.fetch(request);
    }
    return withCors(
      await route(
        {
          env,
          learner: auth.value,
          owner: await ownerFor(env.DB, auth.value.id),
        },
        request,
      ),
      request,
      env,
    );
  } catch (error) {
    if (error instanceof Fault)
      return withCors(
        response(
          { error: { code: error.code, details: error.details } },
          error.status,
        ),
        request,
        env,
      );
    if (error instanceof z.ZodError)
      return withCors(
        response(
          {
            error: {
              code: "invalid-request",
              details: error.issues.map(issueText),
            },
          },
          400,
        ),
        request,
        env,
      );
    console.error(
      "Hadimar API failed",
      error instanceof Error ? error.message : "unknown failure",
    );
    return withCors(
      response({ error: { code: "server-error", details: [] } }, 500),
      request,
      env,
    );
  }
}

export default { fetch: handle } satisfies ExportedHandler<Env>;
