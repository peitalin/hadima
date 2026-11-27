import { copy, type CopyKey } from "./copy";
import * as store from "./store";

export function t(key: CopyKey): string {
  return copy(store.locale(), key);
}
// Fills the {name} placeholders of a copy string.
export function format(key: CopyKey, values: Record<string, string>): string {
  return t(key).replace(/\{(\w+)\}/g, fill.bind(null, values));
}
function fill(
  values: Record<string, string>,
  match: string,
  name: string,
): string {
  return values[name] ?? match;
}
// Chooses the singular or the plural copy for a count, and fills {count}.
export function counted(count: number, one: CopyKey, other: CopyKey): string {
  const locale = store.locale();
  const rule = new Intl.PluralRules(locale).select(count);
  return format(rule === "one" ? one : other, {
    count: new Intl.NumberFormat(locale).format(count),
  });
}
