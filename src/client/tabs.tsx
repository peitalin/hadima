import {
  BookOpen,
  CalendarDays,
  ChartColumn,
  ChevronLeft,
  ChevronRight,
  Circle,
  FileText,
  Folder,
  GraduationCap,
  Layers,
  Plus,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import { matchesDeck } from "./decks";
import { t } from "./i18n";
import { SidebarToggle } from "./sidebar";
import * as store from "./store";
import { Button, IconButton } from "./ui/button";

// Open pages, as browser tabs. Each tab keeps its own page.
export function TabStrip(props: { state: store.AppState }) {
  const state = props.state;
  return (
    <div className="tabstrip">
      {state.sidebar.collapsed && <SidebarToggle collapsed />}
      <button
        type="button"
        className="icon-button tab-history"
        aria-label={t("goBack")}
        onClick={goBack}
      >
        <ChevronLeft size={17} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="icon-button tab-history"
        aria-label={t("goForward")}
        onClick={goForward}
      >
        <ChevronRight size={17} aria-hidden="true" />
      </button>
      <nav className="tab-list" aria-label={t("openPages")}>
        <ul>{state.tabs.map(tabItem.bind(null, state))}</ul>
      </nav>
      <IconButton
        action="new-tab"
        className="tab-history"
        label={t("newTab")}
        title={t("newTab")}
        disabled={state.tabs.length >= store.maximumTabs}
      >
        <Plus size={17} />
      </IconButton>
    </div>
  );
}
function tabItem(state: store.AppState, tab: store.Tab) {
  const label = tabLabel(state, tab);
  const Icon = label.icon;
  const active = tab.id === state.activeTab;
  return (
    <li key={tab.id} className={`page-tab${active ? " active" : ""}`}>
      <Button
        action="select-tab"
        value={tab.id}
        className="tab-select"
        label={`${t("tab")}: ${label.title}`}
        title={label.title}
        current={active}
      >
        <Icon size={15} aria-hidden="true" />
        <span>{label.title}</span>
      </Button>
      {state.tabs.length > 1 && (
        <IconButton
          action="close-tab"
          value={tab.id}
          className="tab-close"
          label={`${t("closeTab")}: ${label.title}`}
          title={t("closeTab")}
        >
          <X size={13} />
        </IconButton>
      )}
    </li>
  );
}
function goBack(): void {
  window.history.back();
}
function goForward(): void {
  window.history.forward();
}
function tabLabel(
  state: store.AppState,
  tab: store.Tab,
): { icon: LucideIcon; title: string } {
  switch (tab.page) {
    case "study":
      if (tab.studying && store.currentQuestion(state.study))
        return { icon: Layers, title: t("studying") };
      if (tab.studyMode === "new")
        return { icon: Circle, title: t("newCardsNav") };
      return { icon: CalendarDays, title: t("today") };
    case "library": {
      const deck =
        state.collection.kind === "ready"
          ? state.collection.value.decks.find(
              matchesDeck.bind(null, tab.libraryDeck),
            )
          : undefined;
      if (deck)
        return {
          icon: deck.parent.kind === "root" ? Folder : FileText,
          title: deck.title,
        };
      return { icon: BookOpen, title: t("libraryNav") };
    }
    case "stats":
      return { icon: ChartColumn, title: t("stats") };
    case "lessons":
      return { icon: GraduationCap, title: t("lessonsTitle") };
    case "trash":
      return { icon: Trash2, title: t("trash") };
  }
}
