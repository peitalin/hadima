import {
  useEffect,
  useState,
  type Dispatch,
  type KeyboardEvent,
  type ChangeEvent,
  type MouseEvent,
} from "react";
import { Search, X, ArrowUpRight } from "lucide-react";
import type { Deck } from "../domain/model";
import { copy } from "./copy";
import * as store from "./store";

export function openDeckSearch(): void {
  if (store.getState().collection.kind !== "ready") return;
  const dialog = document.getElementById("deck-search");
  if (dialog instanceof HTMLDialogElement && !dialog.open) {
    dialog.showModal();
    dialog.querySelector<HTMLInputElement>("input[type=search]")?.focus();
  }
}
function closeDeckSearch(): void {
  const dialog = document.getElementById("deck-search");
  if (dialog instanceof HTMLDialogElement) dialog.close();
}
function dismissSearchBackdrop(event: MouseEvent<HTMLDialogElement>): void {
  if (event.target !== event.currentTarget) return;
  const bounds = event.currentTarget.getBoundingClientRect();
  if (
    event.clientX < bounds.left ||
    event.clientX > bounds.right ||
    event.clientY < bounds.top ||
    event.clientY > bounds.bottom
  )
    closeDeckSearch();
}
function searchShortcut(event: globalThis.KeyboardEvent): void {
  if (
    (event.metaKey || event.ctrlKey) &&
    event.key.toLowerCase() === "k" &&
    !event.isComposing
  ) {
    event.preventDefault();
    openDeckSearch();
  }
}
function registerShortcut(): () => void {
  document.addEventListener("keydown", searchShortcut);
  return removeShortcut;
}
function removeShortcut(): void {
  document.removeEventListener("keydown", searchShortcut);
}
function changeQuery(
  setQuery: Dispatch<string>,
  event: ChangeEvent<HTMLInputElement>,
): void {
  setQuery(event.target.value);
}
function resetQuery(setQuery: Dispatch<string>): void {
  setQuery("");
}
function normalize(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/(\p{Script=Latin})\p{M}+/gu, "$1")
    .normalize("NFC")
    .toLocaleLowerCase()
    .trim();
}
function matchesQuery(query: string, deck: Deck): boolean {
  const terms = normalize(query).split(/\s+/);
  const content = normalize(
    `${deck.title} ${deck.tags.join(" ")} ${deck.sourcePath} ${deck.source}`,
  );
  for (const term of terms) if (!content.includes(term)) return false;
  return true;
}
function searchKeys(event: KeyboardEvent<HTMLDialogElement>): void {
  if (event.nativeEvent.isComposing) return;
  if (event.key === "Escape") {
    event.preventDefault();
    closeDeckSearch();
    return;
  }
  const buttons = Array.from(
    event.currentTarget.querySelectorAll<HTMLButtonElement>(
      ".deck-search-result:not(:disabled)",
    ),
  );
  if (!buttons.length) return;
  const focused = document.activeElement;
  const active =
    focused instanceof HTMLButtonElement ? buttons.indexOf(focused) : -1;
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    const direction = event.key === "ArrowDown" ? 1 : -1;
    let next = (active + direction + buttons.length) % buttons.length;
    if (active < 0) {
      next = 0;
      if (direction === -1) next = buttons.length - 1;
    }
    buttons[next]?.focus();
  } else if (
    event.key === "Enter" &&
    event.target instanceof HTMLInputElement
  ) {
    event.preventDefault();
    buttons[0]?.click();
  }
}
async function selectResult(deck: Deck): Promise<void> {
  const state = store.getState();
  if (state.study.kind === "saving" || state.study.kind === "checking") return;
  closeDeckSearch();
  try {
    if (state.page !== "library") await store.navigate("study");
    await store.selectDeck(deck.id);
  } catch (error) {
    store.report(error);
  }
}
function resultRow(disabled: boolean, deck: Deck) {
  return (
    <li key={deck.id}>
      <button
        type="button"
        className="deck-search-result"
        onClick={selectResult.bind(null, deck)}
        disabled={disabled}
      >
        <span>
          <strong>{deck.title}</strong>
          <small>{deck.sourcePath}</small>
        </span>
        <ArrowUpRight size={16} aria-hidden="true" />
      </button>
    </li>
  );
}
export function DeckSearch(props: { state: store.AppState }) {
  const [query, setQuery] = useState("");
  useEffect(registerShortcut, []);
  const state = props.state;
  const decks =
    state.collection.kind === "ready" ? state.collection.value.decks : [];
  const results = decks.filter(matchesQuery.bind(null, query));
  const busy = state.study.kind === "saving" || state.study.kind === "checking";
  return (
    <dialog
      id="deck-search"
      className="deck-search"
      aria-labelledby="deck-search-title"
      onKeyDown={searchKeys}
      onClick={dismissSearchBackdrop}
      onClose={resetQuery.bind(null, setQuery)}
    >
      <div className="deck-search-heading">
        <h2 id="deck-search-title">{copy(store.locale(), "findDecks")}</h2>
        <button
          type="button"
          className="icon-button"
          aria-label={copy(store.locale(), "close")}
          onClick={closeDeckSearch}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <label className="search">
        <Search size={18} aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={changeQuery.bind(null, setQuery)}
          aria-label={copy(store.locale(), "findDecks")}
          placeholder={copy(store.locale(), "deckSearchExample")}
        />
      </label>
      {busy && (
        <p className="small" role="status">
          {copy(store.locale(), "deckSearchBusy")}
        </p>
      )}
      {results.length === 0 ? (
        <p className="deck-search-empty" role="status">
          {copy(store.locale(), "deckSearchEmpty")}
        </p>
      ) : (
        <ul className="deck-search-results">
          {results.map(resultRow.bind(null, busy))}
        </ul>
      )}
    </dialog>
  );
}
