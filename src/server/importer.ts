import { parseDocument } from "yaml";
import { z } from "zod";
import {
  cardSchema,
  deckSchema,
  languageSchema,
  mediaIdSchema,
  mediaSchema,
  type Card,
  type Collection,
  type Deck,
  type ImportInput,
  type ImportPreview,
  type Media,
  type Recording,
  type Result,
} from "../domain/model";

const metadataSchema = z.strictObject({
  deck_id: z.string(),
  title: z.string().min(1),
  prompt_language: languageSchema,
  answer_language: languageSchema,
  tags: z.array(z.string()).default([]),
  parent_deck_id: z.string().optional(),
});
const markerSchema = z.strictObject({
  id: z.string(),
  kind: z.enum(["recognition", "production", "listening"]),
  prompt_language: languageSchema.optional(),
  answer_language: languageSchema.optional(),
  audio_ja: z.string().optional(),
  audio_en: z.string().optional(),
  audio_language: z.enum(["ja", "en"]).optional(),
});
type Marker = z.infer<typeof markerSchema>;
export type PreparedMedia = { metadata: Media; bytes: Uint8Array };
export type PreparedImport = { preview: ImportPreview; media: PreparedMedia[] };

export async function hash(value: string | Uint8Array): Promise<string> {
  const bytes =
    typeof value === "string" ? new TextEncoder().encode(value) : value;
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new Uint8Array(bytes).buffer,
  );
  let result = "";
  for (const byte of new Uint8Array(digest))
    result += byte.toString(16).padStart(2, "0");
  return result;
}

export function normalizePath(path: string): string {
  const normalized = path.replaceAll("\\", "/");
  if (
    normalized.startsWith("/") ||
    normalized.includes(":") ||
    normalized.split("/").some(invalidSegment)
  )
    throw new Error(`Unsafe media or source path: ${path}`);
  return normalized;
}
function invalidSegment(value: string): boolean {
  return value === ".." || value === "." || value === "";
}
function relativePath(sourcePath: string, reference: string): string {
  const separator = sourcePath.lastIndexOf("/");
  return normalizePath(
    (separator >= 0 ? sourcePath.slice(0, separator + 1) : "") + reference,
  );
}

export function decodeBase64(base64: string): Uint8Array {
  const decoded = atob(base64);
  const bytes = new Uint8Array(decoded.length);
  for (let index = 0; index < decoded.length; index++)
    bytes[index] = decoded.charCodeAt(index);
  return bytes;
}
export function encodeBase64(bytes: Uint8Array): string {
  let raw = "";
  for (const byte of bytes) raw += String.fromCharCode(byte);
  return btoa(raw);
}
function validSignature(
  bytes: Uint8Array,
  contentType: Media["contentType"],
): boolean {
  const head = new TextDecoder().decode(bytes.slice(0, 12));
  switch (contentType) {
    case "audio/mpeg":
      return (
        head.startsWith("ID3") ||
        (bytes[0] === 255 && ((bytes[1] ?? 0) & 224) === 224)
      );
    case "audio/wav":
      return head.startsWith("RIFF") && head.slice(8, 12) === "WAVE";
    case "audio/mp4":
      return head.slice(4, 8) === "ftyp";
    case "image/png":
      return bytes[0] === 137 && head.slice(1, 4) === "PNG";
    case "image/jpeg":
      return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    case "image/webp":
      return head.startsWith("RIFF") && head.slice(8, 12) === "WEBP";
  }
}

function parseMarker(text: string): Marker {
  const match = /^<!--\s*card\s+([\s\S]+?)\s*-->$/.exec(text);
  if (!match?.[1]) throw new Error("Malformed card marker");
  const raw: Record<string, string> = {};
  const attributes = /([a-z_]+)="([^"\n]*)"/g;
  let consumed = "";
  for (const attribute of match[1].matchAll(attributes)) {
    const name = attribute[1];
    const value = attribute[2];
    if (!name || value === undefined || name in raw)
      throw new Error("Invalid or duplicate marker attribute");
    raw[name] = value;
    consumed += attribute[0];
  }
  if (match[1].replace(attributes, "").trim() || !consumed)
    throw new Error("Use quoted marker attributes");
  const marker = markerSchema.parse(raw);
  if (marker.kind !== "listening" && marker.audio_language)
    throw new Error("Only listening cards define audio_language");
  return marker;
}

function singleLineSeparator(text: string): number {
  let codeTicks = 0;
  let found = -1;
  for (let index = 0; index < text.length; index++) {
    if (text[index] === "\\") {
      index++;
      continue;
    }
    if (text[index] === "`") {
      let ticks = 1;
      while (text[index + ticks] === "`") ticks++;
      codeTicks = codeTicks === ticks ? 0 : codeTicks === 0 ? ticks : codeTicks;
      index += ticks - 1;
      continue;
    }
    if (codeTicks === 0 && text.slice(index, index + 2) === "::") {
      if (found !== -1 || text[index + 2] === ":")
        throw new Error("A card needs exactly one :: separator");
      found = index;
      index++;
    }
  }
  return found;
}

function parseSides(lines: string[]): { front: string; back: string } {
  const separators: number[] = [];
  for (let index = 0; index < lines.length; index++)
    if (lines[index] === "?") separators.push(index);
  let front: string;
  let back: string;
  if (separators.length === 1) {
    const separator = separators[0];
    if (separator === undefined) throw new Error("Missing separator");
    front = lines.slice(0, separator).join("\n").trim();
    back = lines
      .slice(separator + 1)
      .join("\n")
      .trim();
  } else if (lines.length === 1 && lines[0]) {
    const separator = singleLineSeparator(lines[0]);
    if (separator < 0) throw new Error("Missing :: or standalone ? separator");
    front = lines[0].slice(0, separator).trim();
    back = lines[0].slice(separator + 2).trim();
  } else throw new Error("Use one standalone ? for a multiline card");
  if (!front || !back) throw new Error("Card front and back must contain text");
  return {
    front: front.replaceAll("\\::", "::"),
    back: back.replaceAll("\\::", "::"),
  };
}

async function parseDeck(
  file: ImportInput["files"][number],
  collection: Collection,
  uploaded: Map<string, PreparedMedia>,
): Promise<{ deck: Deck; cards: Card[] }> {
  const path = normalizePath(file.path);
  if (!path.endsWith(".md")) throw new Error(`${path}: expected a .md file`);
  const lines = file.content.replaceAll("\r\n", "\n").split("\n");
  if (lines[0] !== "---") throw new Error(`${path}: frontmatter is required`);
  const end = lines.indexOf("---", 1);
  if (end < 0) throw new Error(`${path}: close the frontmatter with ---`);
  const document = parseDocument(lines.slice(1, end).join("\n"), {
    uniqueKeys: true,
  });
  if (document.errors.length)
    throw new Error(`${path}: invalid YAML frontmatter`);
  const metadata = metadataSchema.parse(document.toJS());
  const previous = collection.decks.find(
    matchesDeckId.bind(null, metadata.deck_id),
  );
  const mediaPaths = new Map<string, string>();
  if (previous)
    for (const media of previous.mediaPaths)
      mediaPaths.set(media.path, media.mediaId);
  for (const [mediaPath, media] of uploaded)
    mediaPaths.set(mediaPath, media.metadata.id);
  const usedPaths = new Set<string>();
  const cards: Card[] = [];
  let fence = "";
  for (let index = end + 1; index < lines.length; index++) {
    const line = lines[index] ?? "";
    const fenceMatch = /^\s*(`{3,}|~{3,})/.exec(line);
    if (fenceMatch?.[1]) {
      if (!fence) fence = fenceMatch[1];
      else if (line.trim().startsWith(fence)) fence = "";
      continue;
    }
    if (fence || !line.trimStart().startsWith("<!-- card ")) continue;
    const sourceLine = index + 1;
    let markerText = line.trim();
    while (!markerText.endsWith("-->") && index + 1 < lines.length)
      markerText += "\n" + (lines[++index] ?? "");
    try {
      const marker = parseMarker(markerText);
      const block: string[] = [];
      while (index + 1 < lines.length && (lines[index + 1] ?? "").trim()) {
        const next = lines[++index] ?? "";
        if (next.trimStart().startsWith("<!-- card "))
          throw new Error("Separate card blocks with a blank line");
        block.push(next);
      }
      const sides = parseSides(block);
      const promptLanguage = marker.prompt_language ?? metadata.prompt_language;
      const answerLanguage = marker.answer_language ?? metadata.answer_language;
      const recordings: Recording[] = [];
      const images: Card["images"] = [];
      for (const match of `${sides.front}\n${sides.back}`.matchAll(
        /!\[[^\]]*\]\(([^\s)]+)\)/g,
      )) {
        const reference = match[1];
        if (!reference) continue;
        const mediaPath = relativePath(path, reference);
        const mediaId = mediaPaths.get(mediaPath);
        if (!mediaId) throw new Error(`Missing image: ${reference}`);
        const metadata =
          uploaded.get(mediaPath)?.metadata ??
          collection.media.find(matchesMediaId.bind(null, mediaId));
        if (!metadata?.contentType.startsWith("image/"))
          throw new Error(`Expected image: ${reference}`);
        images.push({ reference, mediaId: mediaIdSchema.parse(mediaId) });
        usedPaths.add(mediaPath);
      }
      for (const language of ["ja", "en"] as const) {
        const reference = language === "ja" ? marker.audio_ja : marker.audio_en;
        if (!reference) continue;
        const mediaPath = relativePath(path, reference);
        const mediaId = mediaPaths.get(mediaPath);
        if (!mediaId) throw new Error(`Missing recording: ${reference}`);
        const supplied = uploaded.get(mediaPath)?.metadata;
        const stored = collection.media.find(
          matchesMediaId.bind(null, mediaId),
        );
        if (!(supplied ?? stored)?.contentType.startsWith("audio/"))
          throw new Error(`Expected audio: ${reference}`);
        recordings.push({ language, mediaId: mediaIdSchema.parse(mediaId) });
        usedPaths.add(mediaPath);
      }
      const raw: Record<string, unknown> = {
        id: marker.id,
        deckId: metadata.deck_id,
        kind: marker.kind,
        front: sides.front,
        back: sides.back,
        promptLanguage,
        answerLanguage,
        recordings,
        images,
        sourcePath: path,
        sourceLine,
        status: "active",
        contentRevision: await hash(
          JSON.stringify({
            kind: marker.kind,
            front: sides.front,
            back: sides.back,
            promptLanguage,
            answerLanguage,
            recordings,
            images,
          }),
        ),
      };
      if (marker.kind === "listening") {
        if (marker.audio_language !== promptLanguage)
          throw new Error(
            "Listening cards require an audio_language that matches the prompt",
          );
        const promptAudio = recordings.find(
          matchesRecordingLanguage.bind(null, marker.audio_language),
        );
        // A Japanese prompt can use its cached recording instead.
        if (promptAudio) raw.promptAudio = promptAudio;
        else if (promptLanguage !== "ja")
          throw new Error(
            "Listening cards require matching audio_language and prompt recording",
          );
      }
      cards.push(cardSchema.parse(raw));
    } catch (error) {
      throw new Error(`${path}:${sourceLine}: ${errorMessage(error)}`);
    }
  }
  if (cards.length > 1000)
    throw new Error(`${path}: import at most 1000 cards per deck`);
  const references: Deck["mediaPaths"] = [];
  for (const usedPath of usedPaths)
    references.push({
      path: usedPath,
      mediaId: mediaIdSchema.parse(mediaPaths.get(usedPath)),
    });
  const deck = deckSchema.parse({
    id: metadata.deck_id,
    title: metadata.title,
    tags: metadata.tags,
    parent: metadata.parent_deck_id
      ? { kind: "child", deckId: metadata.parent_deck_id }
      : { kind: "root" },
    mediaPaths: references,
    sourcePath: path,
    source: file.content,
    revision: await hash(file.content),
  });
  return { deck, cards };
}
function matchesDeckId(id: string, deck: Deck): boolean {
  return deck.id === id;
}
function matchesMediaId(id: string, media: Media): boolean {
  return media.id === id;
}
function matchesRecordingLanguage(
  language: string | undefined,
  recording: Recording,
): boolean {
  return recording.language === language;
}
function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Invalid import";
}

// One API request imports at most 1,000 cards and 1 MB of Markdown. A content
// migration runs on a developer machine and writes SQL, so it lifts the limits.
export type ImportLimits = { cards: number; bytes: number };
const requestLimits: ImportLimits = { cards: 1000, bytes: 1_000_000 };

export async function prepareImport(
  input: ImportInput,
  collection: Collection,
  limits: ImportLimits = requestLimits,
): Promise<Result<PreparedImport, string[]>> {
  try {
    let sourceSize = 0;
    for (const file of input.files)
      sourceSize += new TextEncoder().encode(file.content).length;
    if (sourceSize > limits.bytes)
      throw new Error("Import at most 1 MB of Markdown at a time");
    const uploaded = new Map<string, PreparedMedia>();
    for (const file of input.media) {
      const path = normalizePath(file.path);
      if (uploaded.has(path)) throw new Error(`Duplicate media path: ${path}`);
      const bytes = decodeBase64(file.base64);
      if (!validSignature(bytes, file.contentType))
        throw new Error(`Invalid media signature: ${path}`);
      const metadata = mediaSchema.parse({
        id: await hash(bytes),
        contentType: file.contentType,
        size: bytes.length,
      });
      uploaded.set(path, { metadata, bytes });
    }
    const decks: Deck[] = [];
    const cards: Card[] = [];
    const paths = new Set<string>();
    for (const file of input.files) {
      const path = normalizePath(file.path);
      if (paths.has(path)) throw new Error(`Duplicate source path: ${path}`);
      paths.add(path);
      const parsed = await parseDeck(file, collection, uploaded);
      if (decks.some(matchesDeckId.bind(null, parsed.deck.id)))
        throw new Error(`Duplicate deck ID: ${parsed.deck.id}`);
      decks.push(parsed.deck);
      cards.push(...parsed.cards);
    }
    if (cards.length > limits.cards)
      throw new Error("Import at most 1000 cards at a time");
    const submittedDecks = new Set<string>();
    for (const deck of decks) submittedDecks.add(deck.id);
    const allDecks = new Map<string, Deck>();
    for (const deck of collection.decks) allDecks.set(deck.id, deck);
    for (const deck of decks) allDecks.set(deck.id, deck);
    for (const deck of decks) {
      const seen = new Set<string>([deck.id]);
      let parent = deck.parent;
      while (parent.kind === "child") {
        if (seen.has(parent.deckId))
          throw new Error("Deck hierarchy contains a cycle");
        seen.add(parent.deckId);
        const ancestor = allDecks.get(parent.deckId);
        if (!ancestor) throw new Error(`Missing parent deck: ${parent.deckId}`);
        parent = ancestor.parent;
      }
    }
    const ids = new Set<string>();
    const changes: ImportPreview["changes"] = [];
    for (const card of cards) {
      if (ids.has(card.id)) throw new Error(`Duplicate card ID: ${card.id}`);
      ids.add(card.id);
      const previous = collection.cards.find(matchesCardId.bind(null, card.id));
      if (
        previous &&
        (previous.kind !== card.kind ||
          previous.promptLanguage !== card.promptLanguage ||
          previous.answerLanguage !== card.answerLanguage)
      )
        throw new Error(
          `Use a new card ID when changing the learning target: ${card.id}`,
        );
      if (
        previous &&
        previous.deckId !== card.deckId &&
        !submittedDecks.has(previous.deckId)
      )
        throw new Error(`Submit both decks when moving ${card.id}`);
      let kind: ImportPreview["changes"][number]["kind"] = "unchanged";
      if (!previous) kind = "add";
      else if (previous.status === "archived") kind = "reactivate";
      else if (previous.deckId !== card.deckId) kind = "move";
      else if (previous.contentRevision !== card.contentRevision) kind = "edit";
      changes.push({ cardId: card.id, kind });
    }
    for (const card of collection.cards)
      if (
        submittedDecks.has(card.deckId) &&
        !ids.has(card.id) &&
        card.status === "active"
      )
        changes.push({ cardId: card.id, kind: "archive" });
    return {
      ok: true,
      value: {
        preview: {
          contentRevision: collection.contentRevision,
          decks,
          cards,
          changes,
        },
        media: Array.from(uploaded.values()),
      },
    };
  } catch (error) {
    return { ok: false, error: [errorMessage(error)] };
  }
}
function matchesCardId(id: string, card: Card): boolean {
  return card.id === id;
}
