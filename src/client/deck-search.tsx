import {
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type KeyboardEvent,
  type ChangeEvent,
  type MouseEvent,
} from "react";
import { MajikajaGuide } from "./majikaja-guide";
import { Search, X, ArrowUpRight } from "lucide-react";
import {
  assertNever,
  type Deck,
  type Card,
  type DeckId,
} from "../domain/model";
import { cardCategory } from "../domain/categories";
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
type SearchResult =
  | {
      kind: "deck";
      deck: Deck;
      title: string;
      category?: never;
      count?: never;
      searchText: string;
    }
  | {
      kind: "category";
      deck: Deck;
      title: string;
      category: string;
      count: number;
      searchText: string;
    };
function buildSearchResults(decks: Deck[], cards: Card[]): SearchResult[] {
  const results: SearchResult[] = [];
  const deckById = new Map<DeckId, Deck>();
  const categoryCounts = new Map<DeckId, Map<string, number>>();
  for (const deck of decks) {
    deckById.set(deck.id, deck);
    results.push({
      kind: "deck",
      deck,
      title: deck.title,
      searchText: normalize(
        `${deck.title} ${deck.tags.join(" ")} ${deck.sourcePath} ${deck.source}`,
      ),
    });
  }
  for (const card of cards) {
    if (card.status !== "active") continue;
    const label = cardCategory(card);
    if (!label) continue;
    let counts = categoryCounts.get(card.deckId);
    if (!counts) {
      counts = new Map<string, number>();
      categoryCounts.set(card.deckId, counts);
    }
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  for (const [deckId, counts] of categoryCounts) {
    const deck = deckById.get(deckId);
    if (!deck) continue;
    const parent =
      deck.parent.kind === "child" ? deckById.get(deck.parent.deckId) : null;
    for (const [category, count] of counts) {
      results.push({
        kind: "category",
        deck,
        title: category,
        category,
        count,
        searchText: normalize(
          `${category} ${deck.title} ${deck.tags.join(" ")} ${parent?.title ?? ""}`,
        ),
      });
    }
  }
  return results;
}
function collectionSearchResults(
  collection: store.AppState["collection"],
): SearchResult[] {
  if (collection.kind !== "ready") return [];
  return buildSearchResults(collection.value.decks, collection.value.cards);
}
function matchesQuery(query: string, result: SearchResult): boolean {
  const terms = normalize(query).split(/\s+/);
  for (const term of terms) if (!result.searchText.includes(term)) return false;
  return true;
}
function titleMatch(query: string, result: SearchResult): boolean {
  const title = normalize(result.title);
  for (const term of normalize(query).split(/\s+/))
    if (!title.includes(term)) return false;
  return true;
}
function rankResults(
  query: string,
  first: SearchResult,
  second: SearchResult,
): number {
  return Number(titleMatch(query, second)) - Number(titleMatch(query, first));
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
async function selectResult(result: SearchResult): Promise<void> {
  const state = store.getState();
  if (state.study.kind === "saving" || state.study.kind === "checking") return;
  closeDeckSearch();
  try {
    // A result is something to practice, so it opens a session.
    await store.navigate("study");
    switch (result.kind) {
      case "deck":
        await store.selectStudyScope(result.deck.id, null);
        break;
      case "category":
        await store.selectStudyScope(result.deck.id, result.category);
        break;
      default:
        assertNever(result);
    }
    store.startStudying();
  } catch (error) {
    store.report(error);
  }
}
function resultRow(disabled: boolean, result: SearchResult) {
  const label = result.kind === "category" ? "category" : "deck";
  return (
    <li key={JSON.stringify([result.kind, result.deck.id, result.title])}>
      <button
        type="button"
        className="deck-search-result"
        onClick={selectResult.bind(null, result)}
        disabled={disabled}
      >
        <span>
          <strong>{result.title}</strong>
          <small>
            {result.kind === "category"
              ? `${result.deck.title} · ${result.count} ${copy(store.locale(), "cards")}`
              : result.deck.sourcePath}
          </small>
        </span>
        <span className="search-result-kind">
          {copy(store.locale(), label)}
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
  const entries = useMemo(
    collectionSearchResults.bind(null, state.collection),
    [state.collection],
  );
  const results = entries
    .filter(matchesQuery.bind(null, query))
    .sort(rankResults.bind(null, query));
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
      <MajikajaGuide kind="search" />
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
