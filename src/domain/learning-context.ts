import { z } from "zod";
import type { Card } from "./model";

const phraseSchema = z.object({
  id: z.number().int().min(1).max(6),
  ja: z.string().min(1).max(300),
  reading: z.string().max(300),
  en: z.string().min(1).max(300),
});
const contextSchema = z
  .object({
    usage: z.string().min(1).max(2000),
    phrases: z.array(phraseSchema).min(1).max(6),
    englishOrder: z.array(z.number().int().min(1).max(6)).min(1).max(6),
  })
  .superRefine(validateOrder);

function validateOrder(
  value: { phrases: { id: number }[]; englishOrder: number[] },
  context: z.RefinementCtx,
): void {
  const ids = value.phrases.map(phraseId);
  if (
    new Set(ids).size !== ids.length ||
    new Set(value.englishOrder).size !== ids.length ||
    value.englishOrder.length !== ids.length ||
    !value.englishOrder.every(includesId.bind(null, ids))
  ) {
    context.addIssue({
      code: "custom",
      message: "Each phrase must appear exactly once in englishOrder.",
    });
  }
}
function phraseId(phrase: { id: number }): number {
  return phrase.id;
}
function includesId(ids: number[], id: number): boolean {
  return ids.includes(id);
}
export type LearningContext = z.infer<typeof contextSchema>;
export type LearningPhrase = z.infer<typeof phraseSchema>;
export type ContextResult =
  | { kind: "ready"; context: LearningContext }
  | { kind: "missing" }
  | { kind: "invalid" };

export function learningContext(card: Card): ContextResult {
  const match = /^\*\*Context:\*\*\s*([^\n]+)/m.exec(card.back);
  if (!match) return { kind: "missing" };
  try {
    const parsed = contextSchema.safeParse(JSON.parse(match[1] ?? ""));
    return parsed.success
      ? { kind: "ready", context: parsed.data }
      : { kind: "invalid" };
  } catch {
    return { kind: "invalid" };
  }
}
