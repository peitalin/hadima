import type { Element, Root, RootContent } from "hast";
import type { Card } from "../domain/model";
import { japaneseReadingText, promptText } from "../domain/japanese-audio";
import { answerContent } from "../domain/card-content";

type RubySegment = { base: string; reading: string };
type Annotation =
  | { kind: "none" }
  | { kind: "ruby"; text: string; segments: RubySegment[] };

function hiragana(text: string): string {
  return text.replace(/[ァ-ヶ]/g, kanaToHiragana);
}
function kanaToHiragana(character: string): string {
  return String.fromCharCode(character.charCodeAt(0) - 0x60);
}
function escapePattern(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function cardAnnotation(card: Card): Annotation {
  const readingText = japaneseReadingText(card);
  if (!readingText) return { kind: "none" };
  const reading = hiragana(readingText);
  const text =
    card.promptLanguage === "ja"
      ? promptText(card.front.trim())
      : card.answerLanguage === "ja"
        ? answerContent(card).reference.trim()
        : "";
  if (!text || !/[\p{Script=Han}々〆ヶ]/u.test(text)) return { kind: "none" };
  const pieces = text.split(/([\p{Script=Han}々〆ヶ]+)/u).filter(Boolean);
  let pattern = "^";
  for (const piece of pieces) {
    pattern += /^[\p{Script=Han}々〆ヶ]+$/u.test(piece)
      ? "([ぁ-ゖー]+)"
      : escapePattern(hiragana(piece));
  }
  const matched = new RegExp(`${pattern}$`, "u").exec(reading);
  if (!matched) return { kind: "none" };
  const segments: RubySegment[] = [];
  let index = 1;
  for (const piece of pieces) {
    if (/^[\p{Script=Han}々〆ヶ]+$/u.test(piece)) {
      const pronunciation = matched[index++];
      if (!pronunciation) return { kind: "none" };
      segments.push({ base: piece, reading: pronunciation });
    } else segments.push({ base: piece, reading: "" });
  }
  return { kind: "ruby", text, segments };
}

export function rehypeFurigana(annotation: Annotation) {
  return annotateTree.bind(null, annotation);
}
function annotateTree(annotation: Annotation, tree: Root | Element): void {
  if (annotation.kind === "none") return;
  const children: RootContent[] = [];
  for (const child of tree.children) {
    if (
      child.type === "element" &&
      child.tagName !== "code" &&
      child.tagName !== "pre"
    ) {
      annotateTree(annotation, child);
    }
    // The text can follow an English instruction in the same text node.
    if (child.type === "text" && child.value.endsWith(annotation.text)) {
      const instruction = child.value.slice(
        0,
        child.value.length - annotation.text.length,
      );
      if (instruction) children.push({ type: "text", value: instruction });
      for (const segment of annotation.segments) {
        if (!segment.reading)
          children.push({ type: "text", value: segment.base });
        else
          children.push({
            type: "element",
            tagName: "ruby",
            properties: { lang: "ja" },
            children: [
              { type: "text", value: segment.base },
              {
                type: "element",
                tagName: "rp",
                properties: {},
                children: [{ type: "text", value: "(" }],
              },
              {
                type: "element",
                tagName: "rt",
                properties: {},
                children: [{ type: "text", value: segment.reading }],
              },
              {
                type: "element",
                tagName: "rp",
                properties: {},
                children: [{ type: "text", value: ")" }],
              },
            ],
          });
      }
    } else children.push(child);
  }
  tree.children = children;
}
