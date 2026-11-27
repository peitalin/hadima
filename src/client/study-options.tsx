import {
  useRef,
  useState,
  type ChangeEvent,
  type Dispatch,
  type FormEvent,
  type RefObject,
  type SelectHTMLAttributes,
  type SetStateAction,
} from "react";
import { Popover } from "@base-ui/react/popover";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { categories, deckCollection } from "../domain/categories";
import {
  assertNever,
  deckIdSchema,
  type Deck,
  type DeckId,
  type StudyMode,
} from "../domain/model";
import type { CopyKey } from "./copy";
import { t } from "./i18n";
import * as store from "./store";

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
// above the toolbar during a session.
export function StudyOptions(props: { state: store.AppState }) {
  const actions = useRef<Popover.Root.Actions | null>(null);
  const state = props.state;
  return (
    <Popover.Root actionsRef={actions}>
      <Popover.Trigger
        className="study-options-trigger"
        aria-label={`${t("studyOptions")}: ${selectedDeckTitle(state)}`}
        disabled={
          state.study.kind === "checking" || state.study.kind === "saving"
        }
      >
        <SlidersHorizontal size={15} aria-hidden="true" />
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
          align="center"
          collisionPadding={12}
        >
          <Popover.Popup className="study-options-popup">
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
  event: ChangeEvent<HTMLSelectElement>,
): void {
  setDeck(event.target.value ? deckIdSchema.parse(event.target.value) : null);
}
async function submitStudyOptions(
  actions: RefObject<Popover.Root.Actions | null>,
  event: FormEvent<HTMLFormElement>,
): Promise<void> {
  event.preventDefault();
  event.stopPropagation();
  try {
    await store.applyStudyOptions(new FormData(event.currentTarget));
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
  const busy = state.study.kind === "checking" || state.study.kind === "saving";
  return (
    <form onSubmit={submitStudyOptions.bind(null, props.actions)}>
      <fieldset className="study-options-fields" disabled={busy}>
        <CollectionNavigation selected={deck} setDeck={setDeck} />
        <StudySelect
          key={deck ?? "all"}
          label={t("category")}
          id="category"
          name="category"
          defaultValue={
            deck === state.selectedDeck ? (state.category ?? "") : ""
          }
        >
          <option value="">{t("allCategories")}</option>
          {items.map(categoryOption)}
        </StudySelect>
        <fieldset className="practice-options">
          <legend>{t("practice")}</legend>
          <div className="practice-grid">
            {practiceModes.map(practiceOption.bind(null, state.studyMode))}
          </div>
        </fieldset>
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
      </fieldset>
    </form>
  );
}
function categoryOption(label: string) {
  return (
    <option key={label} value={label}>
      {label}
    </option>
  );
}
function rootDeck(deck: Deck): boolean {
  return deck.parent.kind === "root";
}
function collectionOption(deck: Deck) {
  return (
    <option key={deck.id} value={deck.id}>
      {deck.title}
    </option>
  );
}
function childOf(parent: DeckId, deck: Deck): boolean {
  return deck.parent.kind === "child" && deck.parent.deckId === parent;
}
function StudySelect({
  label,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; id: string }) {
  return (
    <label className="study-option-field" htmlFor={props.id}>
      <span>{label}</span>
      <div className="select-control">
        <select {...props}>{children}</select>
        <ChevronDown size={14} aria-hidden="true" />
      </div>
    </label>
  );
}
function CollectionNavigation({
  selected,
  setDeck,
}: {
  selected: DeckId | null;
  setDeck: Dispatch<SetStateAction<DeckId | null>>;
}) {
  const snapshot = store.snapshot();
  const collection = deckCollection(snapshot.decks, snapshot.cards, selected);
  return (
    <>
      <StudySelect
        label={t("collectionLabel")}
        id="collection"
        name="collection"
        value={collection?.root.id ?? ""}
        onChange={changeOptionsDeck.bind(null, setDeck)}
      >
        <option value="">{t("allCollections")}</option>
        {snapshot.decks.filter(rootDeck).map(collectionOption)}
      </StudySelect>
      <StudySelect
        label={t("deck")}
        id="deck"
        name="deck"
        value={selected ?? ""}
        onChange={changeOptionsDeck.bind(null, setDeck)}
        disabled={!collection}
      >
        <option value={collection?.root.id ?? ""}>{t("allDecks")}</option>
        {collection?.decks
          .filter(childOf.bind(null, collection.root.id))
          .map(collectionOption)}
      </StudySelect>
    </>
  );
}
