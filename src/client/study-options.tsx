import {
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type Dispatch,
  type FormEvent,
  type RefObject,
  type SetStateAction,
} from "react";
import { Popover } from "@base-ui/react/popover";
import { Check, ChevronDown, Search, SlidersHorizontal } from "lucide-react";
import { categories, deckCollection } from "../domain/categories";
import {
  assertNever,
  deckIdSchema,
  type Deck,
  type DeckId,
  type Snapshot,
  type StudyMode,
} from "../domain/model";
import type { CopyKey } from "./copy";
import { t } from "./i18n";
import * as store from "./store";
import { Select, type SelectOption } from "./ui/select";

export function selectedDeckTitle(state: store.AppState): string {
  if (state.collection.kind !== "ready" || state.selectedDeck === null)
    return t("allDecks");
  for (const deck of state.collection.value.decks) {
    if (deck.id === state.selectedDeck) return deck.title;
  }
  return t("allDecks");
}
export function practiceLabel(mode: StudyMode): CopyKey {
  switch (mode) {
    case "scheduled":
      return "modeScheduled";
    case "all":
      return "modeAll";
    case "hard":
      return "modeHard";
    case "favorites":
      return "modeFavorites";
    case "new":
      return "modeNew";
    default:
      return assertNever(mode);
  }
}
const practiceModes: StudyMode[] = [
  "scheduled",
  "all",
  "hard",
  "favorites",
  "new",
];

// One trigger opens the study options: under "Start studying" on Today, and
// as the title of the bar during a session. There it shows no icon, and its
// panel hangs from the bar at the full width of the bar.
export function StudyOptions(props: {
  state: store.AppState;
  bar?: RefObject<HTMLDivElement | null>;
}) {
  const actions = useRef<Popover.Root.Actions | null>(null);
  const state = props.state;
  return (
    <Popover.Root actionsRef={actions}>
      <Popover.Trigger
        className="study-options-trigger"
        aria-label={`${t("studyOptions")}: ${selectedDeckTitle(state)}`}
        disabled={state.study.kind === "checking"}
      >
        {!props.bar && <SlidersHorizontal size={15} aria-hidden="true" />}
        <strong>{selectedDeckTitle(state)}</strong>
        {state.category && (
          <>
            <span className="dot-separator" aria-hidden="true" />
            <span>{state.category}</span>
          </>
        )}
        <span className="dot-separator" aria-hidden="true" />
        <span>{t(practiceLabel(state.studyMode))}</span>
        <ChevronDown className="options-chevron" size={13} aria-hidden="true" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          className="study-options-positioner"
          sideOffset={10}
          anchor={props.bar}
          align="center"
          collisionPadding={12}
          // The popup stays under its trigger and scrolls when it is too tall.
          collisionAvoidance={{ side: "none", align: "shift" }}
        >
          <Popover.Popup
            className={
              props.bar ? "study-options-popup bar-wide" : "study-options-popup"
            }
          >
            <div className="study-options-heading">
              <Popover.Title>{t("studyOptions")}</Popover.Title>
              <span>{t("personalPractice")}</span>
            </div>
            <StudyOptionsForm state={state} actions={actions} />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
function changeOptionsDeck(
  setDeck: Dispatch<SetStateAction<DeckId | null>>,
  value: string,
): void {
  setDeck(value ? deckIdSchema.parse(value) : null);
}
async function submitStudyOptions(
  actions: RefObject<Popover.Root.Actions | null>,
  event: FormEvent<HTMLFormElement>,
): Promise<void> {
  event.preventDefault();
  event.stopPropagation();
  const form = new FormData(event.currentTarget);
  // A deck row is a submit button: one click selects the deck and applies.
  const submitter = (event.nativeEvent as SubmitEvent).submitter;
  if (submitter instanceof HTMLButtonElement && submitter.name === "deck")
    form.set("deck", submitter.value);
  try {
    await store.applyStudyOptions(form);
    actions.current?.close();
  } catch (error) {
    store.report(error);
  }
}
function practiceOption(selected: StudyMode, mode: StudyMode) {
  return (
    <label key={mode} className="practice-option">
      <input
        type="radio"
        name="study-mode"
        value={mode}
        defaultChecked={mode === selected}
      />
      <span>{t(practiceLabel(mode))}</span>
    </label>
  );
}
function StudyOptionsForm(props: {
  state: store.AppState;
  actions: RefObject<Popover.Root.Actions | null>;
}) {
  const state = props.state;
  const [deck, setDeck] = useState(state.selectedDeck);
  if (state.collection.kind !== "ready") return null;
  const items = categories(
    state.collection.value.cards,
    state.collection.value.decks,
    deck,
  );
  const busy = state.study.kind === "checking";
  const snapshot = store.snapshot();
  const collection = deckCollection(snapshot.decks, snapshot.cards, deck);
  return (
    <form onSubmit={submitStudyOptions.bind(null, props.actions)}>
      <fieldset className="study-options-fields" disabled={busy}>
        <fieldset className="practice-options">
          <legend>{t("practice")}</legend>
          <div className="practice-grid">
            {practiceModes.map(practiceOption.bind(null, state.studyMode))}
          </div>
        </fieldset>
        {/* The settings stay on the left, and the decks get the right. */}
        <div className="study-options-columns">
          <div>
            <StudySelect
              label={t("collectionLabel")}
              id="collection"
              name="collection"
              value={collection?.root.id ?? ""}
              onValueChange={changeOptionsDeck.bind(null, setDeck)}
              options={[
                { value: "", label: t("allCollections") },
                ...snapshot.decks.filter(rootDeck).map(collectionOption),
              ]}
            />
            {/* The Apply button sends this value. A deck row sends its own. */}
            <input type="hidden" id="deck" name="deck" value={deck ?? ""} />
            <StudySelect
              key={deck ?? "all"}
              label={t("category")}
              id="category"
              name="category"
              defaultValue={
                deck === state.selectedDeck ? (state.category ?? "") : ""
              }
              options={[
                { value: "", label: t("allCategories") },
                ...items.map(categoryOption),
              ]}
            />
            <label className="shuffle-option">
              <span>{t("shuffleCards")}</span>
              <input
                type="checkbox"
                name="shuffle"
                role="switch"
                defaultChecked={state.shuffle}
              />
            </label>
            <button type="submit" className="primary apply-study-options">
              {t("applySession")}
            </button>
          </div>
          <DeckList
            key={collection?.root.id ?? "all"}
            snapshot={snapshot}
            collection={collection}
            applied={state.selectedDeck}
          />
        </div>
      </fieldset>
    </form>
  );
}
function categoryOption(label: string): SelectOption {
  return { value: label, label };
}
function rootDeck(deck: Deck): boolean {
  return deck.parent.kind === "root";
}
function collectionOption(deck: Deck): SelectOption {
  return { value: deck.id, label: deck.title };
}
function childOf(parent: DeckId, deck: Deck): boolean {
  return deck.parent.kind === "child" && deck.parent.deckId === parent;
}
function StudySelect({
  label,
  ...props
}: Parameters<typeof Select>[0] & { label: string }) {
  return (
    <div className="study-option-field">
      <label htmlFor={props.id}>{label}</label>
      <Select {...props} />
    </div>
  );
}
// Reviews that are due now, for each deck that holds them.
function dueCounts(snapshot: Snapshot): Map<DeckId, number> {
  const now = Date.now();
  const deckOf = new Map<string, DeckId>();
  for (const card of snapshot.cards)
    if (card.status === "active") deckOf.set(card.id, card.deckId);
  const counts = new Map<DeckId, number>();
  for (const entry of snapshot.progress) {
    const deck = deckOf.get(entry.cardId);
    if (!deck || entry.schedule.state === "new" || entry.schedule.due > now)
      continue;
    counts.set(deck, (counts.get(deck) ?? 0) + 1);
  }
  return counts;
}
function deckRow(
  applied: DeckId | null,
  due: Map<DeckId, number> | null,
  id: DeckId,
  title: string,
) {
  const count = due?.get(id) ?? 0;
  const current = id === applied;
  return (
    <li key={id}>
      <button
        type="submit"
        name="deck"
        value={id}
        className="deck-option"
        aria-current={current ? "true" : undefined}
      >
        <span>{title}</span>
        {count > 0 && (
          <small>
            {count} {t("due")}
          </small>
        )}
        {current && <Check size={14} aria-hidden="true" />}
      </button>
    </li>
  );
}
function childDeckRow(
  applied: DeckId | null,
  due: Map<DeckId, number>,
  deck: Deck,
) {
  return deckRow(applied, due, deck.id, deck.title);
}
// The decks of the collection, or the decks of every collection when none
// is chosen. A search field filters the rows by title.
function DeckList(props: {
  snapshot: Snapshot;
  collection: { root: Deck; decks: Deck[] } | null;
  applied: DeckId | null;
}) {
  const [query, setQuery] = useState("");
  const due = dueCounts(props.snapshot);
  const decks = props.collection
    ? props.collection.decks.filter(
        childOf.bind(null, props.collection.root.id),
      )
    : everyDeck(props.snapshot);
  const needle = query.trim().toLocaleLowerCase();
  const matches = decks.filter(titleHas.bind(null, needle));
  return (
    <div className="deck-column">
      <label htmlFor="deck-search-field">{t("deck")}</label>
      <div className="deck-search-field">
        <Search size={14} aria-hidden="true" />
        <input
          id="deck-search-field"
          type="search"
          autoComplete="off"
          placeholder={t("searchDeckList")}
          value={query}
          onChange={changeQuery.bind(null, setQuery)}
          onKeyDown={chooseFirstDeck}
        />
      </div>
      <ul className="deck-list" aria-label={t("deck")}>
        {props.collection &&
          !needle &&
          deckRow(props.applied, null, props.collection.root.id, t("allDecks"))}
        {matches.map(childDeckRow.bind(null, props.applied, due))}
        {matches.length === 0 && (
          <li className="deck-list-empty">{t("noDeckMatches")}</li>
        )}
      </ul>
    </div>
  );
}
function everyDeck(snapshot: Snapshot): Deck[] {
  const all: Deck[] = [];
  for (const root of snapshot.decks.filter(rootDeck)) {
    const collection = deckCollection(snapshot.decks, snapshot.cards, root.id);
    if (collection) all.push(...collection.decks);
  }
  return all;
}
function titleHas(needle: string, deck: Deck): boolean {
  return deck.title.toLocaleLowerCase().includes(needle);
}
function changeQuery(
  setQuery: Dispatch<SetStateAction<string>>,
  event: ChangeEvent<HTMLInputElement>,
): void {
  setQuery(event.target.value);
}
// Enter in the search field chooses the first deck in the list. Without this,
// the form would send the Apply button.
function chooseFirstDeck(event: KeyboardEvent<HTMLInputElement>): void {
  if (event.key !== "Enter") return;
  event.preventDefault();
  event.currentTarget
    .closest(".deck-column")
    ?.querySelector<HTMLButtonElement>(".deck-option")
    ?.click();
}
