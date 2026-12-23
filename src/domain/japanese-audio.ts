import { z } from "zod";
import type { Card } from "./model.ts";
import { audioRevisions } from "./audio-revisions.ts";
import { answerContent, type WordGloss } from "./card-content.ts";

export const japaneseVoiceSchema = z.enum(["Aoede", "Charon"]);
export type JapaneseVoice = z.infer<typeof japaneseVoiceSchema>;

// Reviewed readings for syllabus prompts without explicit Reading metadata.
const readings: Record<string, string> = {
  "まず、バターを溶かしてください。": "まず、バターをとかしてください。",
  絞り袋: "しぼりぶくろ",
  型: "かた",
  泡立て器: "あわだてき",
  "薄力粉をふるってください。": "はくりきこをふるってください。",
  "よく混ぜてください。": "よくまぜてください。",
  "180度で15分焼いてください。":
    "ひゃくはちじゅうどでじゅうごふんやいてください。",
  "バターを溶かしてください。": "バターをとかしてください。",
  "もう一度お願いします。": "もういちどおねがいします。",
  "これで合っていますか？": "これであっていますか？",
  "何分焼きますか？": "なんぷんやきますか？",
  "もう少しゆっくりお願いします。": "もうすこしゆっくりおねがいします。",
  "これで大丈夫ですか？": "これでだいじょうぶですか？",
  "どのくらい混ぜますか？": "どのくらいまぜますか？",
  "何度で焼きますか？": "なんどでやきますか？",
  "どうやって作りますか？": "どうやってつくりますか？",
  "これは何ですか？": "これはなんですか？",
  型から外す: "かたからはずす",
  切るように混ぜる: "きるようにまぜる",
  生地を休ませる: "きじをやすませる",
  粉っぽさがなくなるまで: "こなっぽさがなくなるまで",
  粗熱を取る: "あらねつをとる",
  焼き色がつくまで: "やきいろがつくまで",
  さっくり混ぜる: "さっくりまぜる",
};

// A Voice line fixes the voice of a prompt whose speaker is a man or a woman,
// such as an anime line. Other prompts use the voice in the settings.
export function cardVoice(card: Pick<Card, "back">): JapaneseVoice | null {
  const voice = /^\*\*Voice:\*\*\s*(\w+)/m.exec(card.back)?.[1];
  const parsed = japaneseVoiceSchema.safeParse(voice);
  return parsed.success ? parsed.data : null;
}

// A word chunk plays its own recording. A long mark (〜) in the chunk is read
// as a long vowel (ー), and a polite question rises.
export function wordReading(word: WordGloss): string {
  return raiseQuestion(word.audio ?? word.ja.replace(/[〜~]/g, "ー"));
}

// A drill prompt can start with an English instruction and a colon, as in
// "Give the て form: かう". Audio and furigana use only the Japanese after it.
export function promptText(text: string): string {
  return text.replace(/^[A-Za-z][^:\n]*:\s*/, "");
}

export function japaneseReadingText(
  card: Pick<Card, "front" | "back">,
): string | null {
  return (
    card.back.match(/\*\*Reading:\*\*\s*([^\n]+)/i)?.[1]?.trim() ??
    readings[card.front.trim()] ??
    null
  );
}

// An Audio line gives the exact text for speech synthesis. It can contain
// kanji, so a long prompt, such as a test question, needs no kana reading.
export function japaneseReading(card: Pick<Card, "front" | "back">): string {
  const audio = card.back.match(/\*\*Audio:\*\*\s*([^\n]+)/)?.[1]?.trim();
  if (audio) return audio;
  const text = speechText(promptText(japaneseReadingText(card) ?? card.front));
  if (!text || /[\p{Script=Han}a-zA-Z]/u.test(text)) {
    throw new Error(`Add an explicit Japanese Reading for: ${card.front}`);
  }
  return text;
}

// The spoken text of a Japanese answer. A Reading or Audio line belongs to
// the prompt, so an answer with kanji takes its kana from the Notes line
// "Answer: <kana> · <romaji>", or from a kana-only prompt such as
// "Write in kanji: かいしゃいん". Without either, Chirp reads the kanji.
// An "Answer audio" line gives the exact text instead, for a kana answer that
// Chirp reads as another word, such as しょどう (書道) read as 初動.
export function japaneseAnswerReading(card: Card): string {
  const audio = /^\*\*Answer audio:\*\*\s*([^\n]+)/m
    .exec(card.back)?.[1]
    ?.trim();
  if (audio) return audio;
  const reference = answerContent(card).reference.split("\n")[0] ?? "";
  if (!/\p{Script=Han}/u.test(reference)) return speechText(reference);
  const noted = /^\*\*Notes:\*\*\s*Answer:\s*([^·\n]+)/m
    .exec(card.back)?.[1]
    ?.trim();
  if (noted) return speechText(noted);
  const prompt = promptText(card.front.trim());
  if (/^[\p{Script=Hiragana}\p{Script=Katakana}ー・、。\s]+$/u.test(prompt))
    return speechText(prompt);
  return speechText(reference);
}

// Chirp reads a question that ends in か。 with the falling tone of a
// statement, so a polite question (ですか, ましたか, でしょうか, ませんか,
// んですか) ends in ？ and rises. A kanji reading list such as か。いえ。 does
// not change, and そうですか。 ("I see") keeps its falling tone. An Audio line
// is used as written, so a question there ends in ？.
function raiseQuestion(text: string): string {
  return text.replace(/(?<=[すたうん])か。/g, "か？");
}

// Exercise notation and numbers become text that speech synthesis reads well.
function speechText(text: string): string {
  const spoken = text
    .replace(/HACCP/g, "ハサップ")
    .replace(/O157/g, "オーいちごーなな")
    .replace(/(\d)\s*[〜~～]\s*(\d)/g, "$1から$2")
    .replace(/−(\d)/g, "マイナス$1")
    .replace(/4がつ1にち/g, "しがつついたち")
    .replace(/\s*\+\s*(?:noun|negative)/g, "")
    .replace(/\s*\/\s*irregular forms/g, "")
    .replace(/M/g, "エム")
    .replace(/(?<!\d)9じ/g, "くじ")
    .replace(/(?<!\d)7じ/g, "しちじ")
    .replace(/(?<!\d)5じ/g, "ごじ")
    .replace(/(?<!\d)4じ/g, "よじ")
    .replace(/(?<!\d)3じ/g, "さんじ")
    .replace(/5ふん/g, "ごふん")
    .replace(/3ばん/g, "さんばん")
    .replace(/2,400えん/g, "にせんよんひゃくえん")
    .replace(/3,800えん/g, "さんぜんはっぴゃくえん")
    .replace(/[_]{2,}/g, "、")
    .replace(/[~〜～*#]/g, "")
    .replace(/\s*[/／]\s*/g, "。")
    .replace(/\s+/g, "");
  return raiseQuestion(spoken)
    .replace(/^そうですか？$/, "そうですか。")
    .trim();
}

export function japaneseAudioRequest(
  reading: string,
  voice: JapaneseVoice,
): string {
  // Keep the verb intact for TTS phrasing; kana-only とかして introduces a pause.
  const text =
    reading === "まず、バターをとかしてください。"
      ? "まず、バターを溶かしてください。"
      : reading;
  return JSON.stringify({
    input: { text },
    voice: { languageCode: "ja-JP", name: `ja-JP-Chirp3-HD-${voice}` },
    audioConfig: { audioEncoding: "MP3" },
  });
}

export async function japaneseAudioPath(
  reading: string,
  voice: JapaneseVoice,
): Promise<string> {
  const body = new TextEncoder().encode(japaneseAudioRequest(reading, voice));
  const digest = await crypto.subtle.digest("SHA-256", body);
  let hash = "";
  for (const byte of new Uint8Array(digest))
    hash += byte.toString(16).padStart(2, "0");
  const revision = audioRevisions[hash.slice(0, 16)];
  return `/audio/japanese/${hash}.mp3${revision ? `?v=${revision}` : ""}`;
}
