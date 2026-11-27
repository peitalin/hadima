import {
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  type SetStateAction,
} from "react";
import { ChevronDown, Cloud, LoaderCircle } from "lucide-react";
import { keyTime } from "../domain/dates";
import {
  assertNever,
  type Deck,
  type DeckId,
  type ProgressReport,
} from "../domain/model";
import type { CopyKey } from "./copy";
import { matchesDeck, shortDeckTitle } from "./decks";
import { handleChange } from "./events";
import { counted, format, t } from "./i18n";
import * as store from "./store";
import { Button } from "./ui/button";

// Progress shows four questions over time: how often you study (Activity),
// how much you study (Effort), how well you remember (Recall), and which
// lessons you learned and how hard they were (Lessons). Each chart has a
// table view with the same numbers.

type Day = ProgressReport["days"][number];
type Week = ProgressReport["weeks"][number];
type Lesson = ProgressReport["lessons"][number];
type View = "chart" | "table";
type Metric = "reviews" | "minutes" | "newCards";
type Sort = "recent" | "difficulty";
type Range = "13" | "26" | "52";
type Choice<T extends string> = { value: T; label: string };
type Setter<T> = Dispatch<SetStateAction<T>>;

const dayLength = 86_400_000;
// Weekly recall needs this many due reviews in the week.
const minimumDue = 10;
const shortList = 8;

export function Progress(props: { state: store.AppState }) {
  const state = props.state;
  const progress = state.progress;
  const [range, setRange] = useState<Range>("26");
  return (
    <section className="progress-page">
      <h1 className="sr-only">{t("progressTitle")}</h1>
      <Controls deck={state.progressDeck} range={range} setRange={setRange} />
      {progress.kind === "failed" ? (
        <div className="empty">
          <Cloud aria-hidden="true" />
          <p>{t("progressFailed")}</p>
          <Button action="stats" className="primary">
            {t("retry")}
          </Button>
        </div>
      ) : progress.kind === "loading" ? (
        <div className="empty" role="status">
          <LoaderCircle className="spin" aria-hidden="true" />
          <p>{t("loading")}</p>
        </div>
      ) : (
        <Sections
          report={progress.value.report}
          weeks={progress.value.report.weeks.slice(-Number(range))}
          busy={progress.value.deck !== state.progressDeck}
          filtered={state.progressDeck !== null}
        />
      )}
    </section>
  );
}

/* ---------- Controls ---------- */

function rootDeck(deck: Deck): boolean {
  return deck.parent.kind === "root";
}
function deckOption(deck: Deck) {
  return (
    <option key={deck.id} value={deck.id}>
      {deck.title}
    </option>
  );
}
// The deck filter and the range are two pills of the same height, each with
// its label inside. A transparent select covers the deck pill, so a click
// anywhere on it opens the native list.
function Controls(props: {
  deck: DeckId | null;
  range: Range;
  setRange: Setter<Range>;
}) {
  const decks = store.snapshot().decks.filter(rootDeck);
  const chosen = decks.find(matchesDeck.bind(null, props.deck));
  return (
    <div className="progress-controls">
      <div className="progress-filter">
        <label htmlFor="progress-deck" className="progress-filter-label">
          {t("progressDecks")}
        </label>
        <span className="progress-filter-value" aria-hidden="true">
          {chosen?.title ?? t("allDecks")}
        </span>
        <ChevronDown size={15} aria-hidden="true" />
        <select
          id="progress-deck"
          name="progress-deck"
          value={props.deck ?? ""}
          onChange={handleChange}
        >
          <option value="">{t("allDecks")}</option>
          {decks.map(deckOption)}
        </select>
      </div>
      <div className="progress-filter progress-range">
        <span id="progress-range" className="progress-filter-label">
          {t("weeklyCharts")}
        </span>
        <Segmented
          labelledBy="progress-range"
          value={props.range}
          onChange={props.setRange}
          choices={[
            { value: "13", label: t("rangeThreeMonths") },
            { value: "26", label: t("rangeSixMonths") },
            { value: "52", label: t("rangeYear") },
          ]}
        />
      </div>
    </div>
  );
}
function Segmented<T extends string>(props: {
  label?: string;
  labelledBy?: string;
  value: T;
  onChange: Setter<T>;
  choices: Choice<T>[];
}) {
  const select = choose<T>;
  const buttons: ReactNode[] = [];
  for (const choice of props.choices)
    buttons.push(
      <button
        key={choice.value}
        type="button"
        aria-pressed={choice.value === props.value}
        onClick={select.bind(null, props.onChange, choice.value)}
      >
        {choice.label}
      </button>,
    );
  return (
    <div
      className="segmented"
      role="group"
      aria-label={props.label}
      aria-labelledby={props.labelledBy}
    >
      {buttons}
    </div>
  );
}
function choose<T>(onChange: Setter<T>, value: T): void {
  onChange(value);
}
function ViewSwitch(props: {
  section: string;
  view: View;
  setView: Setter<View>;
}) {
  return (
    <Segmented
      label={format("sectionView", { section: props.section })}
      value={props.view}
      onChange={props.setView}
      choices={[
        { value: "chart", label: t("viewChart") },
        { value: "table", label: t("viewTable") },
      ]}
    />
  );
}

/* ---------- Page ---------- */

function hasStarted(lesson: Lesson): boolean {
  return lesson.started !== null;
}
function Sections(props: {
  report: ProgressReport;
  weeks: Week[];
  busy: boolean;
  filtered: boolean;
}) {
  let total = 0;
  for (const day of props.report.days) total += day.reviews;
  if (total === 0 && !props.report.lessons.some(hasStarted))
    return (
      <div className="empty progress-empty" aria-busy={props.busy}>
        <p>{t("progressEmpty")}</p>
      </div>
    );
  return (
    <div className="progress-sections" aria-busy={props.busy}>
      <Activity report={props.report} />
      <Effort report={props.report} weeks={props.weeks} />
      <Recall weeks={props.weeks} />
      <Lessons report={props.report} filtered={props.filtered} />
    </div>
  );
}
function Section(props: {
  id: string;
  title: string;
  insight: string;
  tools: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="progress-section" aria-labelledby={`${props.id}-title`}>
      <div className="progress-section-head">
        <div>
          <h2 id={`${props.id}-title`}>{props.title}</h2>
          <p className="progress-insight">{props.insight}</p>
        </div>
        <div className="progress-tools">{props.tools}</div>
      </div>
      {props.children}
    </section>
  );
}

/* ---------- Formatting ---------- */

function numberText(value: number): string {
  return new Intl.NumberFormat(store.locale()).format(value);
}
function percentText(value: number): string {
  return new Intl.NumberFormat(store.locale(), { style: "percent" }).format(
    value,
  );
}
// Date keys are calendar days. Noon UTC formats to the same day everywhere.
function dateText(key: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(store.locale(), {
    ...options,
    timeZone: "UTC",
  }).format(keyTime(key));
}
function shortDate(key: string): string {
  return dateText(key, { month: "short", day: "numeric" });
}
function weekName(weeks: Week[], index: number): string {
  const week = weeks[index];
  if (!week) return "";
  return index === weeks.length - 1
    ? t("thisWeek")
    : format("weekOf", { date: shortDate(week.start) });
}
function rootFontSize(): number {
  return parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
}
// Round axis steps: 1, 2, 2.5 or 5 times a power of ten.
// The top is at least one per step, so ticks stay whole numbers.
function niceScale(maximum: number, steps: number): Scale {
  const raw = Math.max(maximum, steps) / steps;
  const power = Math.pow(10, Math.floor(Math.log10(raw)));
  const fraction = raw / power;
  const step =
    (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : 5) * power;
  return {
    minimum: 0,
    maximum: Math.max(step, Math.ceil(maximum / step) * step),
    step,
    tick: numberText,
  };
}

/* ---------- Width ---------- */

function useWidth(): [RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(observeWidth.bind(null, ref, setWidth), []);
  return [ref, width];
}
function observeWidth(
  ref: RefObject<HTMLDivElement | null>,
  setWidth: Setter<number>,
): (() => void) | undefined {
  const element = ref.current;
  if (!element) return undefined;
  setWidth(element.clientWidth);
  const observer = new ResizeObserver(resizeWidth.bind(null, setWidth));
  observer.observe(element);
  return observer.disconnect.bind(observer);
}
function resizeWidth(
  setWidth: Setter<number>,
  entries: ResizeObserverEntry[],
): void {
  const entry = entries[0];
  if (entry) setWidth(Math.floor(entry.contentRect.width));
}
function clearIndex(setActive: Setter<number | null>): void {
  setActive(null);
}

/* ---------- Activity ---------- */

function Activity(props: { report: ProgressReport }) {
  const [view, setView] = useState<View>("chart");
  const report = props.report;
  let studied = 0;
  let reviews = 0;
  for (const day of report.days.slice(-365)) {
    if (day.reviews) studied++;
    reviews += day.reviews;
  }
  const levels = heatLevels(report.days);
  const streak = report.streak;
  const title = t("activityTitle");
  return (
    <Section
      id="activity"
      title={title}
      insight={format("activityInsight", { days: numberText(studied) })}
      tools={<ViewSwitch section={title} view={view} setView={setView} />}
    >
      <div className="progress-card">
        {view === "chart" ? (
          <>
            <Heatmap
              days={report.days}
              levels={levels}
              label={format("activityChart", {
                days: numberText(studied),
                reviews: numberText(reviews),
              })}
            />
            <div className="heat-foot">
              <dl className="heat-facts">
                <div>
                  <dt>{t("currentStreak")}</dt>
                  <dd>{counted(streak.current, "dayCount", "daysCount")}</dd>
                </div>
                <div>
                  <dt>{t("longestStreak")}</dt>
                  <dd>
                    {counted(streak.longest, "dayCount", "daysCount")}
                    {streak.longestFrom && streak.longestTo
                      ? ` · ${shortDate(streak.longestFrom)} – ${shortDate(streak.longestTo)}`
                      : ""}
                  </dd>
                </div>
              </dl>
              <HeatLegend levels={levels} />
            </div>
          </>
        ) : (
          <DataTable
            caption={title}
            head={[t("monthColumn"), t("daysStudiedColumn"), t("reviewsLabel")]}
            rows={monthRows(report.days)}
          />
        )}
      </div>
    </Section>
  );
}
// Colour steps follow the quarters of the days with reviews.
function byNumber(left: number, right: number): number {
  return left - right;
}
function heatLevels(days: Day[]): number[] {
  const counts: number[] = [];
  for (const day of days) if (day.reviews) counts.push(day.reviews);
  counts.sort(byNumber);
  const levels: number[] = [];
  for (const share of [0.25, 0.5, 0.75])
    levels.push(
      counts[Math.min(counts.length - 1, Math.floor(counts.length * share))] ??
        1,
    );
  return levels;
}
function heatLevel(levels: number[], reviews: number): number {
  if (reviews === 0) return 0;
  let level = 1;
  for (const limit of levels) if (reviews > limit) level++;
  return Math.min(level, 4);
}
type HeatGeometry = { pitch: number; top: number; size: number };
function Heatmap(props: { days: Day[]; levels: number[]; label: string }) {
  const [scroller, width] = useWidth();
  const [active, setActive] = useState<number | null>(null);
  useLayoutEffect(scrollToEnd.bind(null, scroller), [width]);
  const days = props.days;
  const columns = Math.ceil(days.length / 7);
  const em = rootFontSize();
  const pitch = Math.max(13, Math.min(17, (width - 4) / columns));
  const geometry: HeatGeometry = {
    pitch,
    top: Math.ceil(em * 1.4),
    size: Math.round(pitch - 3),
  };
  const height = Math.ceil(geometry.top + 7 * pitch);
  const last = days.length - 1;
  const shown = active ?? last;
  const today = cellPosition(geometry, last);
  const focus = active === null ? null : cellPosition(geometry, active);
  const shownDay = days[shown];
  return (
    <div className="heatmap">
      <div className="heatmap-grid">
        <svg
          className="heatmap-days"
          width={Math.ceil(em * 2.4)}
          height={height}
          aria-hidden="true"
        >
          {[0, 2, 4].map(weekdayLabel.bind(null, days, geometry))}
        </svg>
        <div className="heatmap-scroll" ref={scroller}>
          {width > 0 && (
            <svg
              width={Math.ceil(columns * pitch) + 2}
              height={height}
              role="img"
              tabIndex={0}
              aria-label={props.label}
              onPointerMove={pointDay.bind(null, geometry, last, setActive)}
              onPointerLeave={clearIndex.bind(null, setActive)}
              onFocus={focusIndex.bind(null, shown, setActive)}
              onBlur={clearIndex.bind(null, setActive)}
              onKeyDown={stepDay.bind(null, last, shown, setActive)}
            >
              {monthLabels(days, geometry, columns)}
              {days.map(dayCell.bind(null, props.levels, geometry))}
              <rect
                className="heat-today"
                x={today.x - 1}
                y={today.y - 1}
                width={geometry.size + 2}
                height={geometry.size + 2}
                rx={4}
              />
              {focus && (
                <rect
                  className="heat-active"
                  x={focus.x - 2}
                  y={focus.y - 2}
                  width={geometry.size + 4}
                  height={geometry.size + 4}
                  rx={5}
                />
              )}
            </svg>
          )}
        </div>
      </div>
      <p className="chart-readout" aria-live="polite">
        {shownDay &&
          `${dateText(shownDay.date, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}: ${
            shownDay.reviews
              ? counted(shownDay.reviews, "reviewCount", "reviewsCount")
              : t("noReviews")
          }`}
      </p>
    </div>
  );
}
function scrollToEnd(ref: RefObject<HTMLDivElement | null>): void {
  const element = ref.current;
  if (element) element.scrollLeft = element.scrollWidth;
}
// Days run down each column from Monday, and columns run left to right.
function cellPosition(
  geometry: HeatGeometry,
  index: number,
): { x: number; y: number } {
  return {
    x: 1 + Math.floor(index / 7) * geometry.pitch,
    y: geometry.top + (index % 7) * geometry.pitch,
  };
}
function weekdayLabel(days: Day[], geometry: HeatGeometry, row: number) {
  const day = days[row];
  if (!day) return null;
  return (
    <text
      key={row}
      className="chart-axis"
      x={0}
      y={geometry.top + row * geometry.pitch + geometry.size - 2}
    >
      {dateText(day.date, { weekday: "short" })}
    </text>
  );
}
// A month label sits over the column that holds the 1st of the month.
function monthLabels(days: Day[], geometry: HeatGeometry, columns: number) {
  const labels: ReactNode[] = [];
  for (const [index, day] of days.entries()) {
    const column = Math.floor(index / 7);
    const starts = day.date.endsWith("-01") || index === 0;
    if (!starts || column > columns - 3) continue;
    // The first column gets a label only when no month starts close to it.
    if (index === 0 && days.slice(0, 21).some(firstOfMonth)) continue;
    labels.push(
      <text
        key={day.date}
        className="chart-axis"
        x={1 + column * geometry.pitch}
        y={geometry.top - 6}
      >
        {dateText(day.date, { month: "short" })}
      </text>,
    );
  }
  return labels;
}
function firstOfMonth(day: Day): boolean {
  return day.date.endsWith("-01");
}
function dayCell(
  levels: number[],
  geometry: HeatGeometry,
  day: Day,
  index: number,
) {
  const position = cellPosition(geometry, index);
  return (
    <rect
      key={day.date}
      className={`heat-${heatLevel(levels, day.reviews)}`}
      x={position.x}
      y={position.y}
      width={geometry.size}
      height={geometry.size}
      rx={3}
    />
  );
}
function pointDay(
  geometry: HeatGeometry,
  last: number,
  setActive: Setter<number | null>,
  event: PointerEvent<SVGSVGElement>,
): void {
  const box = event.currentTarget.getBoundingClientRect();
  const column = Math.floor((event.clientX - box.left - 1) / geometry.pitch);
  const row = Math.floor(
    (event.clientY - box.top - geometry.top) / geometry.pitch,
  );
  const index = column * 7 + row;
  setActive(column >= 0 && row >= 0 && row < 7 && index <= last ? index : null);
}
function focusIndex(index: number, setActive: Setter<number | null>): void {
  setActive(index);
}
// Left and right move a week. Up and down move a day.
function stepDay(
  last: number,
  current: number,
  setActive: Setter<number | null>,
  event: KeyboardEvent<SVGSVGElement>,
): void {
  const moves: Record<string, number> = {
    ArrowLeft: -7,
    ArrowRight: 7,
    ArrowUp: -1,
    ArrowDown: 1,
    Home: -Infinity,
    End: Infinity,
  };
  const move = moves[event.key];
  if (move === undefined) return;
  event.preventDefault();
  setActive(Math.max(0, Math.min(last, current + move)));
}
function HeatLegend(props: { levels: number[] }) {
  const [first, second, third] = props.levels;
  const ranges =
    first !== undefined && second !== undefined && third !== undefined
      ? [
          "0",
          `1–${first}`,
          `${first + 1}–${second}`,
          `${second + 1}–${third}`,
          `${third + 1}+`,
        ]
      : [];
  return (
    <div className="heat-legend">
      <span aria-hidden="true">{t("heatLess")}</span>
      {[0, 1, 2, 3, 4].map(legendSwatch.bind(null, ranges))}
      <span aria-hidden="true">{t("heatMore")}</span>
      <span className="sr-only">
        {format("heatSteps", { steps: ranges.join(", ") })}
      </span>
    </div>
  );
}
// A pointer shows the review range of each level. The hidden text above
// gives all ranges to screen readers.
function legendSwatch(ranges: string[], level: number) {
  const range = ranges[level];
  return (
    <i
      key={level}
      className={`heat-swatch heat-${level}`}
      title={range ? format("heatStep", { range }) : undefined}
    />
  );
}
function monthRows(days: Day[]): string[][] {
  const months = new Map<string, { studied: number; reviews: number }>();
  for (const day of days) {
    const key = day.date.slice(0, 7);
    const month = months.get(key) ?? { studied: 0, reviews: 0 };
    if (day.reviews) month.studied++;
    month.reviews += day.reviews;
    months.set(key, month);
  }
  const rows: string[][] = [];
  for (const [key, month] of months)
    rows.unshift([
      dateText(`${key}-15`, { month: "long", year: "numeric" }),
      numberText(month.studied),
      numberText(month.reviews),
    ]);
  return rows;
}

/* ---------- Weekly charts ---------- */

type Mark = "bars" | "line" | "area" | "quiet";
type Series = { mark: Mark; values: (number | null)[] };
type Scale = {
  minimum: number;
  maximum: number;
  step: number;
  tick: (value: number) => string;
};
type Frame = {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  count: number;
};
type Target = { value: number; label: string };

function bandWidth(frame: Frame): number {
  return (frame.width - frame.left - frame.right) / frame.count;
}
function xAt(frame: Frame, index: number): number {
  return frame.left + bandWidth(frame) * (index + 0.5);
}
function yAt(frame: Frame, scale: Scale, value: number): number {
  const plot = frame.height - frame.top - frame.bottom;
  const share = (value - scale.minimum) / (scale.maximum - scale.minimum);
  return frame.top + plot - Math.max(0, Math.min(1, share)) * plot;
}
function lastValue(values: (number | null)[]): number {
  for (let index = values.length - 1; index >= 0; index--)
    if (values[index] !== null && values[index] !== undefined) return index;
  return values.length - 1;
}
function WeekChart(props: {
  weeks: Week[];
  label: string;
  series: Series[];
  scale: Scale;
  target: Target | null;
  height: number;
  readout: (index: number) => string;
}) {
  const [box, width] = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const em = rootFontSize();
  const frame: Frame = {
    width,
    height: props.height,
    left: Math.ceil(em * 2.9),
    right: 8,
    top: Math.ceil(em * 0.7),
    bottom: Math.ceil(em * 1.8),
    count: props.weeks.length,
  };
  const first = props.series[0];
  const shown = active ?? lastValue(first?.values ?? []);
  const bars = first?.mark === "bars";
  return (
    <div className="week-chart" ref={box}>
      <p className="chart-readout" aria-live="polite">
        {props.readout(shown)}
      </p>
      {width > 0 && (
        <svg
          width={width}
          height={props.height}
          role="img"
          tabIndex={0}
          aria-label={props.label}
          onPointerMove={pointWeek.bind(null, frame, setActive)}
          onPointerLeave={clearIndex.bind(null, setActive)}
          onFocus={focusIndex.bind(null, shown, setActive)}
          onBlur={clearIndex.bind(null, setActive)}
          onKeyDown={stepWeek.bind(null, frame.count - 1, shown, setActive)}
        >
          {gridLines(frame, props.scale)}
          {props.target && targetLine(frame, props.scale, props.target)}
          {monthTicks(frame, props.weeks, em)}
          {active !== null && !bars && (
            <line
              className="chart-cross"
              x1={xAt(frame, active)}
              x2={xAt(frame, active)}
              y1={frame.top}
              y2={frame.height - frame.bottom}
            />
          )}
          {props.series.map(seriesMarks.bind(null, frame, props.scale, active))}
        </svg>
      )}
    </div>
  );
}
function gridLines(frame: Frame, scale: Scale) {
  const lines: ReactNode[] = [];
  for (
    let value = scale.minimum;
    value <= scale.maximum + scale.step / 1000;
    value += scale.step
  ) {
    const y = Math.round(yAt(frame, scale, value)) + 0.5;
    lines.push(
      <g key={value}>
        <line
          className={value === scale.minimum ? "chart-base" : "chart-grid"}
          x1={frame.left}
          x2={frame.width - frame.right}
          y1={y}
          y2={y}
        />
        <text
          className="chart-axis"
          x={frame.left - 8}
          y={y + 4}
          textAnchor="end"
        >
          {scale.tick(value)}
        </text>
      </g>,
    );
  }
  return lines;
}
function targetLine(frame: Frame, scale: Scale, target: Target) {
  const y = Math.round(yAt(frame, scale, target.value)) + 0.5;
  return (
    <g>
      <line
        className="chart-target"
        x1={frame.left}
        x2={frame.width - frame.right}
        y1={y}
        y2={y}
      />
      <text className="chart-axis strong" x={frame.left + 6} y={y - 5}>
        {target.label}
      </text>
    </g>
  );
}
// Label the first week of each month. If labels do not fit, label every
// second or third month, so the steps stay even.
function monthTicks(frame: Frame, weeks: Week[], em: number) {
  const room = bandWidth(frame) * 4.35;
  const every = room >= em * 3 ? 1 : room * 2 >= em * 3 ? 2 : 3;
  const ticks: ReactNode[] = [];
  for (const [index, week] of weeks.entries()) {
    const previous = weeks[index - 1];
    const month = Number(week.start.slice(5, 7)) - 1;
    if (previous && previous.start.slice(5, 7) === week.start.slice(5, 7))
      continue;
    if (index === 0 || month % every !== 0) continue;
    ticks.push(
      <text
        key={week.start}
        className="chart-axis"
        x={xAt(frame, index)}
        y={frame.height - 6}
        textAnchor="middle"
      >
        {dateText(week.start, { month: "short" })}
      </text>,
    );
  }
  return ticks;
}
function seriesMarks(
  frame: Frame,
  scale: Scale,
  active: number | null,
  series: Series,
  key: number,
) {
  if (series.mark === "bars")
    return (
      <g key={key}>
        {series.values.map(
          barMark.bind(null, frame, scale, active, series.values.length - 1),
        )}
      </g>
    );
  const quiet = series.mark === "quiet";
  const last = lastValue(series.values);
  const lastPoint = series.values[last];
  const point = active === null ? null : series.values[active];
  return (
    <g key={key}>
      {series.mark === "area" && (
        <path
          className="chart-area"
          d={areaPath(frame, scale, series.values)}
        />
      )}
      <path
        className={`chart-line${quiet ? " quiet" : ""}`}
        d={linePath(frame, scale, series.values)}
      />
      {lonePoints(frame, scale, series.values, quiet)}
      {lastPoint !== null && lastPoint !== undefined && (
        <circle
          className={`chart-dot${quiet ? " quiet" : ""}`}
          cx={xAt(frame, last)}
          cy={yAt(frame, scale, lastPoint)}
          r={4}
        />
      )}
      {active !== null && point !== null && point !== undefined && (
        <circle
          className={`chart-dot${quiet ? " quiet" : ""}`}
          cx={xAt(frame, active)}
          cy={yAt(frame, scale, point)}
          r={4.5}
        />
      )}
    </g>
  );
}
// Columns grow from the baseline, with round top corners. This week is solid.
function barMark(
  frame: Frame,
  scale: Scale,
  active: number | null,
  last: number,
  value: number | null,
  index: number,
) {
  if (!value) return null;
  const band = bandWidth(frame);
  const width = Math.max(2, Math.min(24, band - 2, band * 0.66));
  const x = xAt(frame, index) - width / 2;
  const top = yAt(frame, scale, value);
  const height = yAt(frame, scale, scale.minimum) - top;
  const radius = Math.min(4, width / 2, height);
  const classes = ["chart-bar"];
  if (index === last) classes.push("current");
  if (index === active) classes.push("active");
  return (
    <path
      key={index}
      className={classes.join(" ")}
      d={`M${x},${top + height}V${top + radius}A${radius},${radius} 0 0 1 ${x + radius},${top}H${x + width - radius}A${radius},${radius} 0 0 1 ${x + width},${top + radius}V${top + height}Z`}
    />
  );
}
// Weeks without a value break the line.
function linePath(frame: Frame, scale: Scale, values: (number | null)[]) {
  let path = "";
  let drawing = false;
  for (const [index, value] of values.entries()) {
    if (value === null) {
      drawing = false;
      continue;
    }
    path += `${drawing ? "L" : "M"}${xAt(frame, index).toFixed(1)},${yAt(frame, scale, value).toFixed(1)}`;
    drawing = true;
  }
  return path;
}
function areaPath(frame: Frame, scale: Scale, values: (number | null)[]) {
  const line = linePath(frame, scale, values);
  if (!line) return "";
  const base = yAt(frame, scale, scale.minimum).toFixed(1);
  const first = values.findIndex(isValue);
  const last = lastValue(values);
  return `${line}L${xAt(frame, last).toFixed(1)},${base}L${xAt(frame, first).toFixed(1)},${base}Z`;
}
function isValue(value: number | null): boolean {
  return value !== null;
}
// A week alone between two gaps gets a dot, so it stays visible.
function lonePoints(
  frame: Frame,
  scale: Scale,
  values: (number | null)[],
  quiet: boolean,
) {
  const dots: ReactNode[] = [];
  for (const [index, value] of values.entries()) {
    if (value === null) continue;
    const before = values[index - 1];
    const after = values[index + 1];
    if (
      (before === null || before === undefined) &&
      (after === null || after === undefined)
    )
      dots.push(
        <circle
          key={index}
          className={`chart-dot${quiet ? " quiet" : ""}`}
          cx={xAt(frame, index)}
          cy={yAt(frame, scale, value)}
          r={3}
        />,
      );
  }
  return dots;
}
function pointWeek(
  frame: Frame,
  setActive: Setter<number | null>,
  event: PointerEvent<SVGSVGElement>,
): void {
  const box = event.currentTarget.getBoundingClientRect();
  const index = Math.floor(
    (event.clientX - box.left - frame.left) / bandWidth(frame),
  );
  setActive(index >= 0 && index < frame.count ? index : null);
}
function stepWeek(
  last: number,
  current: number,
  setActive: Setter<number | null>,
  event: KeyboardEvent<SVGSVGElement>,
): void {
  const moves: Record<string, number> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    Home: -Infinity,
    End: Infinity,
  };
  const move = moves[event.key];
  if (move === undefined) return;
  event.preventDefault();
  setActive(Math.max(0, Math.min(last, current + move)));
}

/* ---------- Effort ---------- */

function metricValue(metric: Metric, week: Week): number {
  switch (metric) {
    case "reviews":
      return week.reviews;
    case "minutes":
      return Math.round(week.seconds / 60);
    case "newCards":
      return week.newCards;
    default:
      return assertNever(metric);
  }
}
const metricTitles: Record<Metric, CopyKey> = {
  reviews: "reviewsPerWeek",
  minutes: "minutesPerWeek",
  newCards: "newCardsPerWeek",
};
function Effort(props: { report: ProgressReport; weeks: Week[] }) {
  const [metric, setMetric] = useState<Metric>("reviews");
  const [view, setView] = useState<View>("chart");
  const weeks = props.weeks;
  const values = weeks.map(metricValue.bind(null, metric));
  const title = t(metricTitles[metric]);
  const section = t("effortTitle");
  return (
    <Section
      id="effort"
      title={section}
      insight={effortInsight(props.report.weeks)}
      tools={
        <>
          <Segmented
            label={t("effortMeasure")}
            value={metric}
            onChange={setMetric}
            choices={[
              { value: "reviews", label: t("reviewsLabel") },
              { value: "minutes", label: t("metricMinutes") },
              { value: "newCards", label: t("metricNewCards") },
            ]}
          />
          <ViewSwitch section={section} view={view} setView={setView} />
        </>
      }
    >
      <div className="progress-card">
        {view === "chart" ? (
          <>
            <h3>{title}</h3>
            <WeekChart
              weeks={weeks}
              label={format("weeklyChart", {
                title,
                weeks: numberText(weeks.length),
              })}
              series={[{ mark: "bars", values }]}
              scale={niceScale(Math.max(...values), 4)}
              target={null}
              height={200}
              readout={effortReadout.bind(null, weeks)}
            />
            <p className="chart-note">
              {t(metric === "minutes" ? "minutesNote" : "partialWeek")}
            </p>
          </>
        ) : (
          <DataTable
            caption={section}
            head={[
              t("weekColumn"),
              t("reviewsLabel"),
              t("minutesColumn"),
              t("metricNewCards"),
            ]}
            rows={weeks.map(effortRow.bind(null, weeks)).reverse()}
          />
        )}
      </div>
    </Section>
  );
}
function effortReadout(weeks: Week[], index: number): string {
  const week = weeks[index];
  if (!week) return "";
  return `${weekName(weeks, index)}: ${counted(week.reviews, "reviewCount", "reviewsCount")} · ${format("minutesEstimate", { count: numberText(Math.round(week.seconds / 60)) })} · ${counted(week.newCards, "newCardCount", "newCardsCount")}`;
}
function effortRow(weeks: Week[], week: Week, index: number): string[] {
  return [
    weekName(weeks, index),
    numberText(week.reviews),
    numberText(Math.round(week.seconds / 60)),
    numberText(week.newCards),
  ];
}
// The past 4 weeks against the 4 weeks before them.
function effortInsight(weeks: Week[]): string {
  let recent = 0;
  let before = 0;
  for (const week of weeks.slice(-4)) recent += week.reviews;
  for (const week of weeks.slice(-8, -4)) before += week.reviews;
  const count = numberText(recent);
  if (before === 0) return format("effortRecent", { count });
  const change = (recent - before) / before;
  if (Math.abs(change) < 0.03) return format("effortSame", { count });
  return format(change > 0 ? "effortMore" : "effortFewer", {
    count,
    percent: percentText(Math.abs(change)),
  });
}

/* ---------- Recall ---------- */

function recallShare(week: Week): number | null {
  return week.scheduled >= minimumDue ? week.recalled / week.scheduled : null;
}
function wouldRecallValue(week: Week): number {
  return Math.round(week.wouldRecall);
}
function longTermValue(week: Week): number {
  return week.longTerm;
}
function learnedValue(week: Week): number {
  return week.learned;
}
function shareTick(value: number): string {
  return percentText(value);
}
function Recall(props: { weeks: Week[] }) {
  const [view, setView] = useState<View>("chart");
  const weeks = props.weeks;
  const shares = weeks.map(recallShare);
  let lowest = 1;
  for (const share of shares)
    if (share !== null) lowest = Math.min(lowest, share);
  const shareScale: Scale = {
    minimum: Math.min(0.6, Math.floor(lowest * 10) / 10),
    maximum: 1,
    step: 0.1,
    tick: shareTick,
  };
  const known = weeks.map(wouldRecallValue);
  const longTerm = weeks.map(longTermValue);
  const memoryScale = niceScale(Math.max(...weeks.map(learnedValue)), 3);
  const latest = weeks.at(-1);
  const section = t("recallTitle");
  const dueTitle = t("dueRecallTitle");
  const memoryTitle = t("memoryTitle");
  return (
    <Section
      id="recall"
      title={section}
      insight={recallInsight(weeks)}
      tools={<ViewSwitch section={section} view={view} setView={setView} />}
    >
      {view === "chart" ? (
        <div className="progress-pair">
          <div className="progress-card">
            <h3>{dueTitle}</h3>
            <p className="small">{t("dueRecallHelp")}</p>
            <WeekChart
              weeks={weeks}
              label={format("weeklyChart", {
                title: dueTitle,
                weeks: numberText(weeks.length),
              })}
              series={[{ mark: "line", values: shares }]}
              scale={shareScale}
              target={{
                value: 0.9,
                label: format("targetLabel", { value: percentText(0.9) }),
              }}
              height={190}
              readout={recallReadout.bind(null, weeks)}
            />
          </div>
          <div className="progress-card">
            <h3>{memoryTitle}</h3>
            <p className="small">{t("memoryHelp")}</p>
            <ul className="chart-key">
              <li>
                <i aria-hidden="true" />
                {t("wouldRecall")}{" "}
                <strong>
                  {numberText(latest ? wouldRecallValue(latest) : 0)}
                </strong>
              </li>
              <li>
                <i className="quiet" aria-hidden="true" />
                {t("longTermCards")}{" "}
                <strong>{numberText(latest?.longTerm ?? 0)}</strong>
              </li>
            </ul>
            <WeekChart
              weeks={weeks}
              label={format("weeklyChart", {
                title: memoryTitle,
                weeks: numberText(weeks.length),
              })}
              series={[
                { mark: "area", values: known },
                { mark: "quiet", values: longTerm },
              ]}
              scale={memoryScale}
              target={null}
              height={170}
              readout={memoryReadout.bind(null, weeks)}
            />
          </div>
        </div>
      ) : (
        <div className="progress-card">
          <DataTable
            caption={section}
            head={[
              t("weekColumn"),
              dueTitle,
              t("dueReviewsColumn"),
              t("wouldRecall"),
              t("longTermCards"),
              t("learnedCards"),
            ]}
            rows={weeks.map(recallRow.bind(null, weeks)).reverse()}
          />
        </div>
      )}
    </Section>
  );
}
function recallReadout(weeks: Week[], index: number): string {
  const week = weeks[index];
  if (!week) return "";
  const share = recallShare(week);
  if (share === null) return `${weekName(weeks, index)}: ${t("tooFewDue")}`;
  return `${weekName(weeks, index)}: ${format("recalledShare", { share: percentText(share) })} · ${counted(week.scheduled, "dueReviewCount", "dueReviewsCount")}`;
}
function memoryReadout(weeks: Week[], index: number): string {
  const week = weeks[index];
  if (!week) return "";
  return `${weekName(weeks, index)}: ${t("wouldRecall")} ${numberText(wouldRecallValue(week))} · ${t("longTermCards")} ${numberText(week.longTerm)} · ${t("learnedCards")} ${numberText(week.learned)}`;
}
function recallRow(weeks: Week[], week: Week, index: number): string[] {
  const share = recallShare(week);
  return [
    weekName(weeks, index),
    share === null ? "—" : percentText(share),
    numberText(week.scheduled),
    numberText(wouldRecallValue(week)),
    numberText(week.longTerm),
    numberText(week.learned),
  ];
}
function hasShare(week: Week): boolean {
  return recallShare(week) !== null;
}
function pooledShare(weeks: Week[]): number | null {
  let scheduled = 0;
  let recalled = 0;
  for (const week of weeks) {
    scheduled += week.scheduled;
    recalled += week.recalled;
  }
  return scheduled >= minimumDue * 2 ? recalled / scheduled : null;
}
// The first 4 weeks with due reviews against the past 4 weeks.
function recallInsight(weeks: Week[]): string {
  const measured = weeks.filter(hasShare);
  const start = measured[0];
  const from = pooledShare(measured.slice(0, 4));
  const to = pooledShare(weeks.slice(-4));
  if (!start || from === null || to === null) return t("recallTooFew");
  if (Math.abs(to - from) < 0.02)
    return format("recallSteady", { value: percentText(to) });
  return format("recallRose", {
    from: percentText(from),
    to: percentText(to),
    month: dateText(start.start, { month: "long" }),
  });
}

/* ---------- Lessons ---------- */

function isLearned(lesson: Lesson): boolean {
  return lesson.learned !== null;
}
function byRecent(left: Lesson, right: Lesson): number {
  return (right.started ?? "").localeCompare(left.started ?? "");
}
function byDifficulty(left: Lesson, right: Lesson): number {
  return (right.difficulty ?? 0) - (left.difficulty ?? 0);
}
function flip(value: boolean): boolean {
  return !value;
}
function toggle(setValue: Setter<boolean>): void {
  setValue(flip);
}
// The time axis runs from the month of the first lesson to today.
type Axis = { from: number; span: number; months: string[]; every: number };
function lessonAxis(lessons: Lesson[], today: string): Axis {
  let first = today;
  for (const lesson of lessons)
    if (lesson.started && lesson.started < first) first = lesson.started;
  const start = `${first.slice(0, 7)}-01`;
  const months: string[] = [];
  for (let month = start; month <= today; month = nextMonth(month))
    months.push(month);
  const from = keyTime(start);
  return {
    from,
    span: keyTime(today) + dayLength - from,
    months,
    every: Math.max(1, Math.ceil(months.length / 6)),
  };
}
function nextMonth(key: string): string {
  const year = Number(key.slice(0, 4));
  const month = Number(key.slice(5, 7));
  return month === 12
    ? `${year + 1}-01-01`
    : `${year}-${String(month + 1).padStart(2, "0")}-01`;
}
function axisShare(axis: Axis, time: number): number {
  return Math.max(0, Math.min(100, ((time - axis.from) / axis.span) * 100));
}
function Lessons(props: { report: ProgressReport; filtered: boolean }) {
  const [sort, setSort] = useState<Sort>("recent");
  const [all, setAll] = useState(false);
  const report = props.report;
  const started = report.lessons.filter(hasStarted);
  const sorted = [...started].sort(sort === "recent" ? byRecent : byDifficulty);
  const shown = all ? sorted : sorted.slice(0, shortList);
  const axis = lessonAxis(started, report.today);
  const learned = started.filter(isLearned).length;
  const row: RowContext = {
    decks: store.snapshot().decks,
    axis,
    filtered: props.filtered,
    today: report.today,
  };
  return (
    <Section
      id="lessons"
      title={t("lessonsTitle")}
      insight={format("lessonsInsight", {
        learned: numberText(learned),
        open: numberText(started.length - learned),
        waiting: numberText(report.lessons.length - started.length),
      })}
      tools={
        <Segmented
          label={t("sortLessons")}
          value={sort}
          onChange={setSort}
          choices={[
            { value: "recent", label: t("sortRecent") },
            { value: "difficulty", label: t("sortDifficulty") },
          ]}
        />
      }
    >
      {started.length > 0 && (
        <div className="progress-card lesson-list">
          <div className="lesson-head" aria-hidden="true">
            <span>{t("lessonColumn")}</span>
            <div className="lesson-months">
              {axis.months.map(monthMark.bind(null, axis))}
            </div>
            <span>{t("difficultyColumn")}</span>
            <span>{t("recallChangeColumn")}</span>
          </div>
          <ul>{shown.map(lessonRow.bind(null, row))}</ul>
          {sorted.length > shortList && (
            <div className="lesson-foot">
              <button
                type="button"
                className="secondary"
                aria-expanded={all}
                onClick={toggle.bind(null, setAll)}
              >
                {all
                  ? t("showFewerLessons")
                  : format("showAllLessons", {
                      count: numberText(sorted.length),
                    })}
              </button>
            </div>
          )}
        </div>
      )}
    </Section>
  );
}
function monthMark(axis: Axis, month: string, index: number) {
  if (index % axis.every !== 0) return null;
  return (
    <span
      key={month}
      style={{ left: `${axisShare(axis, keyTime(month) + 14 * dayLength)}%` }}
    >
      {dateText(month, { month: "short" })}
    </span>
  );
}
function monthLine(axis: Axis, month: string, index: number) {
  if (index === 0) return null;
  return (
    <i
      key={month}
      className="lesson-tick"
      style={{ left: `${axisShare(axis, keyTime(month))}%` }}
    />
  );
}
type RowContext = {
  decks: Deck[];
  axis: Axis;
  filtered: boolean;
  today: string;
};
function dateSpan(from: string, to: string): string {
  return from === to
    ? shortDate(from)
    : `${shortDate(from)} – ${shortDate(to)}`;
}
function difficultyBand(value: number): CopyKey {
  return value < 5
    ? "difficultyLow"
    : value < 7
      ? "difficultyMedium"
      : "difficultyHigh";
}
function lessonRow(row: RowContext, lesson: Lesson) {
  const deck = row.decks.find(matchesDeck.bind(null, lesson.deckId));
  const title = deck
    ? row.filtered
      ? shortDeckTitle(deck)
      : deck.title
    : lesson.deckId;
  const started = lesson.started ?? row.today;
  const end = lesson.learned ?? row.today;
  const left = axisShare(row.axis, keyTime(started) - dayLength / 2);
  const right = axisShare(row.axis, keyTime(end) + dayLength / 2);
  const done = lesson.learned !== null;
  return (
    <li key={lesson.deckId} className="lesson-row">
      <div>
        <p className="lesson-name">{title}</p>
        <p className="lesson-meta">
          <span className={`lesson-state${done ? " done" : ""}`}>
            {t(done ? "lessonLearned" : "lessonInProgress")}
          </span>
          {" · "}
          {done
            ? `${dateSpan(started, end)} · ${counted(lesson.cards, "cardCount", "cardsCount")}`
            : `${format("lessonSince", { date: shortDate(started) })} · ${format(
                "lessonSeen",
                {
                  seen: numberText(lesson.seen),
                  total: numberText(lesson.cards),
                },
              )}`}
        </p>
      </div>
      <div className="lesson-track" aria-hidden="true">
        {row.axis.months.map(monthLine.bind(null, row.axis))}
        <i
          className={`lesson-span${done ? "" : " open"}`}
          style={{ left: `${left}%`, width: `${Math.max(0, right - left)}%` }}
        />
        <i
          className={`lesson-end${done ? "" : " open"}`}
          style={{ left: `${right}%` }}
        />
      </div>
      <div>
        <p className="lesson-cell-label" aria-hidden="true">
          {t("difficultyLabel")}
        </p>
        {lesson.difficulty === null ? (
          <p className="small">—</p>
        ) : (
          <div className="meter">
            <div className="meter-track" aria-hidden="true">
              <i style={{ width: `${lesson.difficulty * 10}%` }} />
            </div>
            <strong>
              <span className="sr-only">
                {format("difficultyValue", {
                  value: lesson.difficulty.toFixed(1),
                })}
              </span>
              <span aria-hidden="true">{lesson.difficulty.toFixed(1)}</span>
            </strong>
            <small>{t(difficultyBand(lesson.difficulty))}</small>
          </div>
        )}
      </div>
      <div>
        <p className="lesson-cell-label" aria-hidden="true">
          {t("recallChangeColumn")}
        </p>
        <RecallChange lesson={lesson} />
      </div>
    </li>
  );
}
// Two dots on a 40–100% track: the first reviews, then the last reviews.
function RecallChange(props: { lesson: Lesson }) {
  const first = props.lesson.recallFirst;
  const last = props.lesson.recallLast;
  if (first === null || last === null)
    return <p className="small">{t("tooFewReviews")}</p>;
  const from = dumbbellShare(first);
  const to = dumbbellShare(last);
  const change = Math.round((last - first) * 100);
  return (
    <>
      <div className="dumbbell" aria-hidden="true">
        <i
          className="dumbbell-link"
          style={{
            left: `${Math.min(from, to)}%`,
            width: `${Math.abs(to - from)}%`,
          }}
        />
        <i className="dumbbell-from" style={{ left: `${from}%` }} />
        <i className="dumbbell-to" style={{ left: `${to}%` }} />
      </div>
      <p className="recall-change">
        <span className="sr-only">
          {format("recallChange", {
            from: percentText(first),
            to: percentText(last),
            count: numberText(props.lesson.recallWindow),
          })}
        </span>
        <span aria-hidden="true">
          {percentText(first)} → {percentText(last)}{" "}
          <span className="small">
            ({change > 0 ? "+" : change < 0 ? "−" : "±"}
            {Math.abs(change)})
          </span>
        </span>
      </p>
    </>
  );
}
function dumbbellShare(value: number): number {
  return ((Math.max(0.4, value) - 0.4) / 0.6) * 100;
}

/* ---------- Tables ---------- */

// The text view of a chart. The first cell of a row names the row.
function DataTable(props: {
  caption: string;
  head: string[];
  rows: string[][];
}) {
  return (
    <div
      className="table-wrap"
      role="region"
      aria-label={props.caption}
      tabIndex={0}
    >
      <table className="data-table">
        <caption className="sr-only">{props.caption}</caption>
        <thead>
          <tr>{props.head.map(headCell)}</tr>
        </thead>
        <tbody>{props.rows.map(tableRow)}</tbody>
      </table>
    </div>
  );
}
function headCell(label: string) {
  return (
    <th key={label} scope="col">
      {label}
    </th>
  );
}
function tableRow(row: string[]) {
  return <tr key={row[0]}>{row.map(tableCell)}</tr>;
}
function tableCell(value: string, index: number) {
  return index === 0 ? (
    <th key={index} scope="row">
      {value}
    </th>
  ) : (
    <td key={index}>{value}</td>
  );
}
