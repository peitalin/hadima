import type { ComponentPropsWithoutRef } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { assertNever, type Card } from "../domain/model";
import { answerContent, answerLines } from "../domain/card-content";
import { apiUrl } from "./api";
import type { CopyKey } from "./copy";
import { cardAnnotation, rehypeFurigana } from "./furigana";

export function readingFrom(card: Card): string {
  return answerContent(card).reading;
}
export function referenceFrom(card: Card): string {
  return answerContent(card).reference;
}
export function cardLabel(card: Card): CopyKey {
  switch (card.kind) {
    case "recognition":
      return "read";
    case "production":
      return "produce";
    case "listening":
      return "listen";
    default:
      return assertNever(card);
  }
}
// The second line is always English: the usual translation of an English
// answer, or the direct translation of a Japanese one.
export function SecondAnswerLine(props: { card: Card }) {
  const text = answerLines(props.card).second;
  return text ? (
    <div className="answer-second" lang="en">
      <CardMarkdown card={props.card} text={text} />
    </div>
  ) : null;
}
function imagePath(card: Card, src: string): string {
  const entry = card.images.find(imageReferenceMatches.bind(null, src));
  return entry ? `${apiUrl}/api/media/${entry.mediaId}` : "";
}
function imageReferenceMatches(
  reference: string,
  image: Card["images"][number],
): boolean {
  return image.reference === reference;
}
function cardImage(card: Card, props: ComponentPropsWithoutRef<"img">) {
  const src = typeof props.src === "string" ? imagePath(card, props.src) : "";
  return src ? (
    <img src={src} alt={props.alt ?? ""} loading="lazy" />
  ) : (
    <span className="small">[{props.alt}]</span>
  );
}
function safeLink(props: ComponentPropsWithoutRef<"a">) {
  return (
    <a href={props.href} target="_blank" rel="noopener noreferrer">
      {props.children}
    </a>
  );
}
export function CardMarkdown(props: { card: Card; text: string }) {
  const components: Components = {
    img: cardImage.bind(null, props.card),
    a: safeLink,
  };
  return (
    <Markdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[[rehypeFurigana, cardAnnotation(props.card)]]}
      components={components}
    >
      {props.text}
    </Markdown>
  );
}
