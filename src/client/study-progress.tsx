import type { AppState } from "./store";
import { copy } from "./copy";

export function StudyProgress(props: { state: AppState }) {
  const state = props.state;
  if (state.collection.kind !== "ready") return null;
  const collection = state.collection.value;
  const locale = collection.settings.locale;
  const number = new Intl.NumberFormat(locale);
  const stats = state.stats;
  const today =
    stats.kind === "ready" ? (stats.value.activity.at(-1)?.count ?? 0) : null;
  const due = stats.kind === "ready" ? stats.value.due : null;
  return (
    <section
      className="study-progress"
      aria-label={copy(locale, "progressTitle")}
    >
      <div className="paper progress-widget">
        <span>{copy(locale, "sessionProgress")}</span>
        <strong>
          {number.format(state.completed)}{" "}
          <small>/ {number.format(state.sessionTotal)}</small>
        </strong>
        <progress
          aria-label={copy(locale, "sessionProgress")}
          value={state.completed}
          max={Math.max(1, state.sessionTotal)}
        />
      </div>
      <div className="paper progress-widget">
        <span>{copy(locale, "reviewedToday")}</span>
        <strong>{today === null ? "—" : number.format(today)}</strong>
        <small>{copy(locale, "allDecks")}</small>
      </div>
      <div className="paper progress-widget">
        <span>{copy(locale, "dueNow")}</span>
        <strong>{due === null ? "—" : number.format(due)}</strong>
        <small>{copy(locale, "allDecks")}</small>
      </div>
      {stats.kind === "failed" && (
        <div className="widget-status" role="status">
          <span>{copy(locale, "progressFailed")}</span>
          <button type="button" className="secondary" data-action="study-stats">
            {copy(locale, "retry")}
          </button>
        </div>
      )}
      {stats.kind === "loading" && (
        <p className="widget-status" role="status">
          {copy(locale, "loading")}
        </p>
      )}
    </section>
  );
}
