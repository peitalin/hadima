import type { KeyboardEvent, MouseEvent } from "react";
import * as store from "./store";

// These actions open a page. A modified click opens the page in a new tab.
const pageActions = new Set([
  "study",
  "new-cards",
  "stats",
  "library",
  "open-deck",
  "trash",
]);
function actionButton(event: MouseEvent<HTMLElement>) {
  if (!(event.target instanceof Element)) return null;
  const button = event.target.closest<HTMLButtonElement>("button[data-action]");
  return button && !button.disabled ? button : null;
}
export function handleClick(event: MouseEvent<HTMLElement>): void {
  const button = actionButton(event);
  if (!button) return;
  event.stopPropagation();
  const name = button.dataset.action ?? "";
  const value = button.dataset.value ?? "";
  const run =
    (event.metaKey || event.ctrlKey) && pageActions.has(name)
      ? store.openInNewTab(name, value)
      : store.action(name, value);
  void run.catch(store.report);
}
// A middle click opens a page in a new tab, or closes a tab.
export function handleAuxClick(event: MouseEvent<HTMLElement>): void {
  if (event.button !== 1) return;
  const button = actionButton(event);
  if (!button) return;
  const name = button.dataset.action ?? "";
  const value = button.dataset.value ?? "";
  let run: Promise<void> | null = null;
  if (name === "select-tab") run = store.action("close-tab", value);
  else if (pageActions.has(name)) run = store.openInNewTab(name, value);
  if (!run) return;
  event.preventDefault();
  void run.catch(store.report);
}
export function handleChange(event: { target: EventTarget }): void {
  const target = event.target;
  if (
    target instanceof HTMLInputElement &&
    target.name === "pronounce-new-cards"
  )
    store.setPronounceNewCards(target.checked);
  if (target instanceof HTMLTextAreaElement && target.name === "answer") {
    target.setCustomValidity("");
    store.changeAnswer(target.value);
  }
  if (target instanceof HTMLInputElement && target.name === "search")
    store.changeSearch(target.value);
  if (target instanceof HTMLSelectElement && target.name === "progress-deck")
    store.selectProgressDeck(target.value);
  if (target instanceof HTMLSelectElement && target.name === "assessment")
    store.correctAssessment(target.value);
  if (target instanceof HTMLInputElement && target.files) {
    if (target.name === "import-files")
      void store.importFiles(Array.from(target.files)).catch(store.report);
    const file = target.files.item(0);
    if (target.name === "backup-file" && file)
      void store.readBackup(file).catch(store.report);
    target.value = "";
  }
}
export function handleKeyDown(event: KeyboardEvent<HTMLElement>): void {
  if (
    event.target instanceof HTMLTextAreaElement &&
    event.target.name === "answer" &&
    event.key === "Enter" &&
    !event.shiftKey &&
    !event.nativeEvent.isComposing
  ) {
    event.preventDefault();
    void store.check().catch(store.report);
  }
}
