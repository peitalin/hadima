import * as store from "./store";

// Seven days as bars, with a count above each bar. The current day is solid.
export type ChartDay = { date: string; count: number; current: boolean };
export function DayChart(props: { days: ChartDay[] }) {
  let maximum = 1;
  for (const day of props.days) maximum = Math.max(maximum, day.count);
  return (
    <ol className="activity-chart">
      {props.days.map(chartDay.bind(null, maximum))}
    </ol>
  );
}
function chartDay(maximum: number, day: ChartDay) {
  const date = new Date(`${day.date}T12:00:00Z`);
  const label = new Intl.DateTimeFormat(store.locale(), {
    weekday: "short",
    timeZone: "UTC",
  }).format(date);
  const fullDate = new Intl.DateTimeFormat(store.locale(), {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(date);
  return (
    <li
      key={day.date}
      className={day.current ? "current" : undefined}
      aria-label={`${fullDate}: ${day.count}`}
    >
      <div className="activity-column">
        <div
          className="activity-bar"
          style={{ height: `${(day.count / maximum) * 100}%` }}
        >
          <span>{day.count}</span>
        </div>
      </div>
      <span className="activity-day">{label}</span>
    </li>
  );
}

// Calendar dates in the collection's time zone, as YYYY-MM-DD.
export function dateKey(time: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(time);
}
export function addDays(key: string, days: number): string {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (day ?? 1) + days))
    .toISOString()
    .slice(0, 10);
}
