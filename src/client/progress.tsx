import { Cloud, LoaderCircle } from "lucide-react";
import { ratings, type RecallRating } from "../domain/model";
import { DayChart, type ChartDay } from "./day-chart";
import { t } from "./i18n";
import * as store from "./store";
import { Button } from "./ui/button";

export function Progress(props: { state: store.AppState }) {
  const stats = props.state.stats;
  const number = new Intl.NumberFormat(store.locale());
  return (
    <section className="progress-page">
      <h1 className="sr-only">{t("progressTitle")}</h1>
      {stats.kind === "failed" ? (
        <div className="empty">
          <Cloud aria-hidden="true" />
          <p>{t("progressFailed")}</p>
          <Button action="stats" className="primary">
            {t("retry")}
          </Button>
        </div>
      ) : stats.kind === "loading" ? (
        <div className="empty" role="status">
          <LoaderCircle className="spin" aria-hidden="true" />
          <p>{t("loading")}</p>
        </div>
      ) : (
        <>
          <p className="kicker">{t("totalReviews")}</p>
          <p className="progress-hero">{number.format(stats.value.reviews)}</p>
          <hr className="rule" />
          <div className="stat-grid">
            <Stat
              value={number.format(stats.value.activity.at(-1)?.count ?? 0)}
              label={t("reviewedToday")}
            />
            <Stat
              value={
                stats.value.reviews
                  ? new Intl.NumberFormat(store.locale(), {
                      style: "percent",
                    }).format(stats.value.successful / stats.value.reviews)
                  : "—"
              }
              label={t("recall")}
            />
            <Stat value={number.format(stats.value.due)} label={t("dueNow")} />
            <Stat
              value={number.format(
                store.snapshot().settings.favoriteCardIds.length,
              )}
              label={t("modeFavorites")}
            />
          </div>
          <ReviewActivity days={stats.value.activity} />
          <RatingSplit counts={stats.value.ratings} />
        </>
      )}
    </section>
  );
}
function Stat(props: { value: string; label: string }) {
  return (
    <div className="stat">
      <strong>{props.value}</strong>
      <span>{props.label}</span>
    </div>
  );
}
type ActivityDay = { date: string; count: number };
function ReviewActivity(props: { days: ActivityDay[] }) {
  return (
    <section className="progress-section">
      <h2>
        {store.locale() === "fr"
          ? "Révisions · 7 derniers jours"
          : "Reviews · past 7 days"}
      </h2>
      <DayChart days={props.days.map(chartDay.bind(null, props.days.length))} />
    </section>
  );
}
// The last day is today.
function chartDay(length: number, day: ActivityDay, index: number): ChartDay {
  return { ...day, current: index === length - 1 };
}
function RatingSplit(props: { counts: Record<RecallRating, number> }) {
  let total = 0;
  for (const rating of ratings) total += props.counts[rating];
  return (
    <section className="progress-section">
      <h2>{t("ratingLabel")}</h2>
      <p className="small">{t("recallHelp")}</p>
      {total > 0 && (
        <div className="rating-split" aria-hidden="true">
          {ratings.map(splitSegment.bind(null, props.counts))}
        </div>
      )}
      <div className="rating-stats">
        {ratings.map(statRating.bind(null, props.counts))}
      </div>
    </section>
  );
}
function splitSegment(
  counts: Record<RecallRating, number>,
  rating: RecallRating,
) {
  return (
    <span
      key={rating}
      className={rating}
      style={{ flexGrow: counts[rating] }}
    />
  );
}
function statRating(
  counts: Record<RecallRating, number>,
  rating: RecallRating,
) {
  return (
    <div key={rating} className={`rating-label ${rating}`}>
      <span>{t(rating)}</span>
      <strong>{counts[rating]}</strong>
    </div>
  );
}
