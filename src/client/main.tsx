import { useSyncExternalStore, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import { ArrowUpRight, Cloud, LoaderCircle } from "lucide-react";
import "@fontsource-variable/inter";
import { assertNever } from "../domain/model";
import { apiUrl } from "./api";
import { DeckSearch } from "./deck-search";
import { handleAuxClick, handleClick, handleKeyDown } from "./events";
import { t } from "./i18n";
import { GrammarSheet } from "./grammar-sheet";
import { ImportModal } from "./import-modal";
import { LessonPages } from "./lesson-pages";
import { Library } from "./library";
import { Notice } from "./notice";
import { Progress } from "./progress";
import { Sidebar, SidebarResizer } from "./sidebar";
import * as store from "./store";
import { StudySession } from "./study";
import { TabStrip } from "./tabs";
import { Toasts } from "./toast";
import { TodayPage, TodayPill, Welcome } from "./today";
import { Button } from "./ui/button";
import "./styles.css";

function inSession(state: store.AppState): boolean {
  return (
    state.page === "study" &&
    state.studying &&
    state.collection.kind === "ready" &&
    store.currentQuestion(state.study) !== null
  );
}
function App() {
  const state = useSyncExternalStore(store.subscribe, store.getState);
  const session = inSession(state);
  return (
    <div
      className={`app${state.sidebar.collapsed ? " sidebar-collapsed" : ""}${session ? " in-session" : ""}`}
      style={{ "--sidebar-width": `${state.sidebar.width}px` } as CSSProperties}
      onClick={handleClick}
      onAuxClick={handleAuxClick}
      onKeyDown={handleKeyDown}
    >
      <a className="skip-link" href="#main">
        {store.locale() === "fr" ? "Aller au contenu" : "Skip to content"}
      </a>
      <Sidebar state={state} />
      <SidebarResizer sidebar={state.sidebar} />
      <DeckSearch state={state} />
      <ImportModal state={state} />
      <GrammarSheet state={state} />
      <Toasts session={session} />
      <div className="main-column">
        <TabStrip state={state} />
        <main
          id="main"
          tabIndex={-1}
          className={`panel${session ? " in-session" : ""}`}
        >
          <Notice state={state} />
          {state.collection.kind === "loading" ? (
            <div className="empty" role="status">
              <LoaderCircle className="spin" aria-hidden="true" />
              <p>{t("loading")}</p>
            </div>
          ) : state.collection.kind === "failed" ? (
            <div className="empty">
              <Cloud aria-hidden="true" />
              <h1>{t("offline")}</h1>
              <Button action="initialize" className="primary">
                {t("retry")}
              </Button>
              <a href={`${apiUrl}/api/health`} target="_blank" rel="noreferrer">
                Cloudflare Access <ArrowUpRight size={14} />
              </a>
            </div>
          ) : (
            <Page state={state} session={session} />
          )}
          {!session &&
            state.collection.kind === "ready" &&
            (state.page === "study" || state.page === "stats") && (
              <TodayPill state={state} />
            )}
        </main>
      </div>
    </div>
  );
}
function Page(props: { state: store.AppState; session: boolean }) {
  switch (props.state.page) {
    case "study":
      if (store.snapshot().decks.length === 0) return <Welcome />;
      return props.session ? (
        <StudySession state={props.state} />
      ) : (
        <TodayPage state={props.state} />
      );
    case "library":
    case "trash":
      return <Library state={props.state} />;
    case "stats":
      return <Progress state={props.state} />;
    case "lessons":
      return <LessonPages />;
    default:
      return assertNever(props.state.page);
  }
}

const root = document.getElementById("root");
if (!root) throw new Error("App root is missing");
createRoot(root).render(<App />);
store.restoreSidebar();
store.restoreTabs();
store.pageFromLocation();
store.startSync();
void store.initialize();
