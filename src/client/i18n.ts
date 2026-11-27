import { copy, type CopyKey } from "./copy";
import * as store from "./store";

export function t(key: CopyKey): string {
  return copy(store.locale(), key);
}
