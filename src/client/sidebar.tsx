import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type KeyboardEvent,
  type PointerEvent,
  type SetStateAction,
} from "react";
import {
  BookOpen,
  CalendarDays,
  ChartColumn,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FileText,
  Folder,
  GraduationCap,
  Plus,
  Search,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import type { Deck, DeckId, Snapshot } from "../domain/model";
import { openDeckSearch } from "./deck-search";
import {
  childDecks,
  deckCounts,
  shortDeckTitle,
  type DeckCounts,
} from "./decks";
import { t } from "./i18n";
import { SettingsDrawer } from "./settings";
import * as store from "./store";
import { Button, IconButton } from "./ui/button";

// On wide screens this is the sidebar. On narrow screens CSS turns it into a
// top bar with the same buttons, so each action exists once in the page.
export function Sidebar(props: { state: store.AppState }) {
  const state = props.state;
  const ready = state.collection.kind === "ready";
  const remaining = Math.max(0, state.sessionTotal - state.completed);
  const studyPage = state.page === "study";
  const library = state.page === "library" && state.libraryDeck === null;
  const wide = useWideLayout();
  const hidden = state.sidebar.collapsed && wide;
  useEffect(registerSidebarShortcut, []);
  return (
    <aside id="sidebar" className="sidebar" inert={hidden}>
      <div className="sidebar-head">
        <span className="wordmark">
          hadimar<span aria-hidden="true">·</span>
        </span>
        <SidebarToggle collapsed={false} />
      </div>
      <button
        type="button"
        className="deck-search-trigger"
        onClick={openDeckSearch}
        aria-label={t("findDecks")}
        aria-keyshortcuts="Meta+K Control+K"
        title={`${t("findDecks")} (⌘K / Ctrl+K)`}
        disabled={!ready}
      >
        <Search size={16} aria-hidden="true" />
        <span>{t("searchDecks")}</span>
        <kbd aria-hidden="true">⌘K</kbd>
      </button>
      <nav
        className="sidebar-nav"
        aria-label={
          store.locale() === "fr" ? "Navigation principale" : "Main navigation"
        }
      >
        <NavItem
          action="study"
          icon={CalendarDays}
          label={t("today")}
          count={state.studyMode === "new" ? state.dueCount : remaining}
          active={studyPage && state.studyMode !== "new"}
        />
        <NavItem
          action="stats"
          icon={ChartColumn}
          label={t("stats")}
          active={state.page === "stats"}
        />
        <NavItem
          action="library"
          icon={BookOpen}
          label={t("libraryNav")}
          active={library}
        />
        <NavItem
          action="lessons"
          icon={GraduationCap}
          label={t("lessonsTitle")}
          active={state.page === "lessons"}
        />
      </nav>
      {state.collection.kind === "ready" && (
        <DeckTree state={state} snapshot={state.collection.value} />
      )}
      {ready && (
        <div className="sidebar-tools">
          <SettingsDrawer state={state} />
          <NavItem
            action="trash"
            icon={Trash2}
            label={t("trash")}
            active={state.page === "trash"}
          />
        </div>
      )}
      <p className={`sidebar-foot sync-${state.connection}`}>
        <span className="sync-dot" aria-hidden="true" />
        {t(state.connection)}
      </p>
    </aside>
  );
}
function NavItem(props: {
  action: string;
  icon: LucideIcon;
  label: string;
  active: boolean;
  count?: number;
  quiet?: boolean;
}) {
  const Icon = props.icon;
  return (
    <Button
      action={props.action}
      className={`nav-item${props.active ? " active" : ""}`}
      current={props.active}
    >
      <Icon size={17} aria-hidden="true" />
      <span className="nav-label">{props.label}</span>
      {props.count ? (
        <span
          className={`count${props.quiet ? " quiet" : ""}`}
          aria-hidden="true"
        >
          {props.count}
        </span>
      ) : null}
    </Button>
  );
}

type TreeProps = {
  state: store.AppState;
  decks: Deck[];
  counts: Map<DeckId, DeckCounts>;
  open: Set<DeckId>;
  setOpen: Dispatch<SetStateAction<Set<DeckId>>>;
};
function DeckTree(props: { state: store.AppState; snapshot: Snapshot }) {
  const snapshot = props.snapshot;
  const counts = useMemo(
    deckCounts.bind(
      null,
      snapshot.decks,
      snapshot.cards,
      snapshot.progress,
      Date.now(),
    ),
    [snapshot],
  );
  // Every collection starts closed. The learner opens the ones they want.
  const [open, setOpen] = useState<Set<DeckId>>(emptySet);
  const roots = childDecks(snapshot.decks, null);
  const tree: TreeProps = {
    state: props.state,
    decks: snapshot.decks,
    counts,
    open,
    setOpen,
  };
  return (
    <section className="sidebar-section" aria-labelledby="sidebar-decks">
      {/* The + button covers the whole heading row. The label repeats its
          name for pointer and keyboard users. */}
      <div className="sidebar-section-head">
        <h2 id="sidebar-decks" className="sidebar-label">
          {t("libraryTitle")}
        </h2>
        <IconButton
          action="import"
          className="sidebar-add"
          label={t("addDecks")}
        >
          <Plus size={16} />
        </IconButton>
        <span className="sidebar-tip" aria-hidden="true">
          {t("addDecks")}
        </span>
      </div>
      {roots.length > 0 && (
        <ul className="deck-tree">{roots.map(deckRow.bind(null, tree, 0))}</ul>
      )}
    </section>
  );
}
function emptySet(): Set<DeckId> {
  return new Set();
}
function toggleDeck(
  setOpen: Dispatch<SetStateAction<Set<DeckId>>>,
  id: DeckId,
): void {
  setOpen(toggledSet.bind(null, id));
}
function toggledSet(id: DeckId, current: Set<DeckId>): Set<DeckId> {
  const next = new Set(current);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}
function deckRow(tree: TreeProps, depth: number, deck: Deck) {
  const children = childDecks(tree.decks, deck.id);
  const expanded = tree.open.has(deck.id);
  const active =
    tree.state.page === "library" && tree.state.libraryDeck === deck.id;
  const due = tree.counts.get(deck.id)?.due ?? 0;
  const Icon = depth === 0 ? Folder : FileText;
  return (
    <li key={deck.id}>
      <div
        className={`deck-row${active ? " active" : ""}`}
        style={{ paddingInlineStart: `${depth * 18}px` }}
      >
        {children.length > 0 ? (
          <button
            type="button"
            className="deck-caret"
            aria-expanded={expanded}
            aria-label={`${t("expandDeck")}: ${deck.title}`}
            onClick={toggleDeck.bind(null, tree.setOpen, deck.id)}
          >
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        ) : (
          <span className="deck-caret" aria-hidden="true" />
        )}
        <Button
          action="open-deck"
          value={deck.id}
          className="deck-link"
          current={active}
          title={deck.title}
        >
          <Icon
            size={depth === 0 ? 16 : 15}
            fill={depth === 0 ? "currentColor" : "none"}
            aria-hidden="true"
          />
          <span className="nav-label">
            {depth === 0 ? deck.title : shortDeckTitle(deck)}
          </span>
          {due > 0 && (
            <span className="count" aria-hidden="true">
              {due}
            </span>
          )}
        </Button>
      </div>
      {expanded && children.length > 0 && (
        <ul>{children.map(deckRow.bind(null, tree, depth + 1))}</ul>
      )}
    </li>
  );
}

// The same button hides the sidebar from its head and shows it again from the
// tab strip.
export function SidebarToggle(props: { collapsed: boolean }) {
  const label = props.collapsed ? t("showSidebar") : t("hideSidebar");
  const Icon = props.collapsed ? ChevronsRight : ChevronsLeft;
  return (
    <button
      type="button"
      className="icon-button sidebar-toggle"
      data-action="toggle-sidebar"
      aria-label={label}
      aria-controls="sidebar"
      aria-expanded={!props.collapsed}
      aria-keyshortcuts="Meta+Backslash Control+Backslash"
      title={`${label} (⌘\\)`}
    >
      <Icon size={18} aria-hidden="true" />
    </button>
  );
}
function toggleShortcut(event: globalThis.KeyboardEvent): void {
  if ((event.metaKey || event.ctrlKey) && event.key === "\\") {
    event.preventDefault();
    store.setSidebar({ collapsed: !store.getState().sidebar.collapsed });
  }
}
function registerSidebarShortcut(): () => void {
  document.addEventListener("keydown", toggleShortcut);
  return removeSidebarShortcut;
}
function removeSidebarShortcut(): void {
  document.removeEventListener("keydown", toggleShortcut);
}

// Below this width the sidebar is a top bar, which never collapses.
const wideLayout = "(min-width: 861px)";
function subscribeWide(notify: () => void): () => void {
  const query = window.matchMedia(wideLayout);
  query.addEventListener("change", notify);
  return query.removeEventListener.bind(query, "change", notify);
}
function isWide(): boolean {
  return window.matchMedia(wideLayout).matches;
}
function useWideLayout(): boolean {
  return useSyncExternalStore(subscribeWide, isWide);
}

// Drag the handle, or focus it and use the arrow keys, to change the width.
export function SidebarResizer(props: { sidebar: store.Sidebar }) {
  if (props.sidebar.collapsed) return null;
  return (
    <div
      role="separator"
      className="sidebar-resizer"
      aria-orientation="vertical"
      aria-label={t("resizeSidebar")}
      aria-controls="sidebar"
      aria-valuemin={store.sidebarWidths.min}
      aria-valuemax={store.sidebarWidths.max}
      aria-valuenow={props.sidebar.width}
      tabIndex={0}
      onPointerDown={startResize}
      onKeyDown={resizeByKey}
      onDoubleClick={resetWidth}
    />
  );
}
type Drag = {
  handle: HTMLElement;
  app: HTMLElement;
  startX: number;
  startWidth: number;
  width: number;
};
let drag: Drag | null = null;
function startResize(event: PointerEvent<HTMLDivElement>): void {
  const handle = event.currentTarget;
  const app = handle.closest<HTMLElement>(".app");
  if (event.button !== 0 || !app) return;
  event.preventDefault();
  handle.setPointerCapture(event.pointerId);
  const width = store.getState().sidebar.width;
  drag = { handle, app, startX: event.clientX, startWidth: width, width };
  app.classList.add("resizing");
  handle.addEventListener("pointermove", moveResize);
  handle.addEventListener("pointerup", endResize);
  handle.addEventListener("pointercancel", endResize);
}
// The width changes on the element during the drag, without a render.
function moveResize(event: globalThis.PointerEvent): void {
  if (!drag) return;
  const direction = document.dir === "rtl" ? -1 : 1;
  drag.width = store.sidebarWidth(
    drag.startWidth + (event.clientX - drag.startX) * direction,
  );
  drag.app.style.setProperty("--sidebar-width", `${drag.width}px`);
}
function endResize(): void {
  if (!drag) return;
  drag.handle.removeEventListener("pointermove", moveResize);
  drag.handle.removeEventListener("pointerup", endResize);
  drag.handle.removeEventListener("pointercancel", endResize);
  drag.app.classList.remove("resizing");
  store.setSidebar({ width: drag.width });
  drag = null;
}
function keyedWidth(key: string, width: number): number | null {
  switch (key) {
    case "ArrowLeft":
      return width - 16;
    case "ArrowRight":
      return width + 16;
    case "Home":
      return store.sidebarWidths.min;
    case "End":
      return store.sidebarWidths.max;
    default:
      return null;
  }
}
function resizeByKey(event: KeyboardEvent<HTMLDivElement>): void {
  const width = keyedWidth(event.key, store.getState().sidebar.width);
  if (width === null) return;
  event.preventDefault();
  store.setSidebar({ width });
}
function resetWidth(): void {
  store.setSidebar({ width: store.sidebarWidths.initial });
}
