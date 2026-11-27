import { z } from "zod";
import { chartAccentIdSchema, themeIdSchema } from "./model";

const color = z.string().regex(/^#[a-fA-F0-9]{6}$/);
const baseColors = z.strictObject({
  // The window frame behind the sidebar and the page panel.
  frame: color,
  panel: color,
  surface: color,
  text: color,
  muted: color,
  faint: color,
  line: color,
  controlLine: color,
  error: color,
  onError: color,
  success: color,
  onSuccess: color,
  // Each recall rating has a tint, text on that tint, a solid fill, and text
  // on that fill.
  again: color,
  onAgain: color,
  againSolid: color,
  onAgainSolid: color,
  hard: color,
  onHard: color,
  hardSolid: color,
  onHardSolid: color,
  good: color,
  onGood: color,
  goodSolid: color,
  onGoodSolid: color,
  easy: color,
  onEasy: color,
  easySolid: color,
  onEasySolid: color,
});
const accentColors = z.strictObject({
  focus: color,
  primary: color,
  onPrimary: color,
  selected: color,
  onSelected: color,
  accent: color,
});
export const themeSchema = z.strictObject({
  id: themeIdSchema,
  name: z.string(),
  appearance: z.enum(["light", "dark"]),
  colors: z.strictObject({ ...baseColors.shape, ...accentColors.shape }),
  // The chart accent when the settings choose none.
  chartAccentId: chartAccentIdSchema,
});
export type Theme = z.infer<typeof themeSchema>;
const chartColors = z.strictObject({
  // Lines, dots, the current bar, and finished lessons.
  chart: color,
  // The other bars, lesson spans, and earlier recall.
  chartSoft: color,
  // Heatmap days from few reviews to many. An empty day stays neutral.
  chartHeat1: color,
  chartHeat2: color,
  chartHeat3: color,
  chartHeat4: color,
});
export type ChartColors = z.infer<typeof chartColors>;
export const chartAccentSchema = z.strictObject({
  id: chartAccentIdSchema,
  // Colours for light themes and for dark themes.
  light: chartColors,
  dark: chartColors,
});
export type ChartAccent = z.infer<typeof chartAccentSchema>;

// Rating colours come from OKLCH ramps with one hue per rating. The solid
// fills also differ in lightness: amber is light, red and blue are dark, and
// green sits between. So every pair stays apart with deuteranopia,
// protanopia, and tritanopia (simulated OKLab distance 10 or more). Text on a
// tint and text on a fill keep at least 4.5:1.
const light: z.infer<typeof baseColors> = {
  frame: "#ebebed",
  panel: "#f6f6f7",
  surface: "#ffffff",
  text: "#171717",
  muted: "#5c5c63",
  faint: "#8e8e95",
  line: "#e4e4e7",
  controlLine: "#8a8a91",
  error: "#fdebe9",
  onError: "#b72b2e",
  success: "#daf8ec",
  onSuccess: "#246f59",
  again: "#fdebe9",
  onAgain: "#b72b2e",
  againSolid: "#ba2c2f",
  onAgainSolid: "#ffffff",
  hard: "#fdeed6",
  onHard: "#7c5c1f",
  hardSolid: "#f5b946",
  onHardSolid: "#1c1917",
  good: "#daf8ec",
  onGood: "#246f59",
  goodSolid: "#37a182",
  onGoodSolid: "#1c1917",
  easy: "#eaf0fd",
  onEasy: "#2151e8",
  easySolid: "#1b48dc",
  onEasySolid: "#ffffff",
};
const dark: z.infer<typeof baseColors> = {
  frame: "#09090a",
  panel: "#141416",
  surface: "#1c1c1f",
  text: "#f4f4f5",
  muted: "#a1a1aa",
  faint: "#6c6c74",
  line: "#2c2c31",
  controlLine: "#77777f",
  error: "#3f2220",
  onError: "#e7827b",
  success: "#103328",
  onSuccess: "#59b295",
  again: "#3f2220",
  onAgain: "#e7827b",
  againSolid: "#bd3838",
  onAgainSolid: "#ffffff",
  hard: "#37290f",
  onHard: "#c19951",
  hardSolid: "#e7b45a",
  onHardSolid: "#141416",
  good: "#103328",
  onGood: "#59b295",
  goodSolid: "#4ba589",
  onGoodSolid: "#141416",
  easy: "#202b42",
  onEasy: "#7f9fe3",
  easySolid: "#315dd5",
  onEasySolid: "#ffffff",
};
// Village of Hollows: warm parchment, moss, rose and heather from the art.
const hollows: z.infer<typeof baseColors> = {
  frame: "#ece4d4",
  panel: "#f6f0e4",
  surface: "#fffaf0",
  text: "#343d35",
  muted: "#565b4e",
  faint: "#8a8a7b",
  line: "#e2d9c6",
  controlLine: "#837e6a",
  error: "#fce7e7",
  onError: "#a04149",
  success: "#d7f5e8",
  onSuccess: "#3a6a58",
  again: "#fce7e7",
  onAgain: "#a04149",
  againSolid: "#a6444c",
  onAgainSolid: "#ffffff",
  hard: "#f9ebd3",
  onHard: "#725d36",
  hardSolid: "#deb86f",
  onHardSolid: "#2a2418",
  good: "#d7f5e8",
  onGood: "#3a6a58",
  goodSolid: "#5d9f86",
  onGoodSolid: "#2a2418",
  easy: "#e9ecfd",
  onEasy: "#544ec5",
  easySolid: "#4f49bc",
  onEasySolid: "#ffffff",
};

export const themes: Theme[] = z.array(themeSchema).parse([
  {
    id: "light",
    name: "Light",
    appearance: "light",
    colors: {
      ...light,
      focus: "#171717",
      primary: "#1c1c1c",
      onPrimary: "#ffffff",
      selected: "#e4e4e7",
      onSelected: "#171717",
      accent: "#d99aa9",
    },
    chartAccentId: "blue",
  },
  {
    id: "dark",
    name: "Dark",
    appearance: "dark",
    colors: {
      ...dark,
      focus: "#f4f4f5",
      primary: "#ededef",
      onPrimary: "#111113",
      selected: "#2a2a2f",
      onSelected: "#f4f4f5",
      accent: "#d99aa9",
    },
    chartAccentId: "blue",
  },
  {
    id: "hollows",
    name: "Village of Hollows",
    appearance: "light",
    colors: {
      ...hollows,
      focus: "#45604a",
      primary: "#45604a",
      onPrimary: "#fff9ee",
      selected: "#e4e8d5",
      onSelected: "#3d5141",
      accent: "#d99aa9",
    },
    chartAccentId: "sage",
  },
]);

// Each ramp keeps one OKLCH hue and steps by lightness, so the levels stay
// apart with every colour vision type. Solid and soft marks keep at least
// 3:1 against the surface of every theme. Heatmap levels keep at least 1.28:1
// between neighbours, from the empty day to the darkest level. Sage uses the
// moss of Village of Hollows as its solid colour.
export const chartAccents: ChartAccent[] = z.array(chartAccentSchema).parse([
  {
    id: "blue",
    light: {
      chart: "#0f4fc9",
      chartSoft: "#4886fe",
      chartHeat1: "#b0ccff",
      chartHeat2: "#74a3fc",
      chartHeat3: "#397af7",
      chartHeat4: "#0f4fc9",
    },
    dark: {
      chart: "#81adfd",
      chartSoft: "#2968e4",
      chartHeat1: "#033492",
      chartHeat2: "#0f4fc9",
      chartHeat3: "#3171ee",
      chartHeat4: "#81adfd",
    },
  },
  {
    id: "teal",
    light: {
      chart: "#026363",
      chartSoft: "#0d9a9b",
      chartHeat1: "#85dad9",
      chartHeat2: "#30b5b6",
      chartHeat3: "#068e8f",
      chartHeat4: "#026363",
    },
    dark: {
      chart: "#3bbebd",
      chartSoft: "#077c7d",
      chartHeat1: "#014545",
      chartHeat2: "#006363",
      chartHeat3: "#048585",
      chartHeat4: "#3bbebd",
    },
  },
  {
    id: "violet",
    light: {
      chart: "#6b38c1",
      chartSoft: "#9c70fb",
      chartHeat1: "#d1c4fe",
      chartHeat2: "#b092ff",
      chartHeat3: "#9264ef",
      chartHeat4: "#6b38c1",
    },
    dark: {
      chart: "#b79dff",
      chartSoft: "#8253dc",
      chartHeat1: "#510f9f",
      chartHeat2: "#6b38c1",
      chartHeat3: "#8a5be5",
      chartHeat4: "#b79dff",
    },
  },
  {
    id: "rose",
    light: {
      chart: "#ad0d57",
      chartSoft: "#ea5389",
      chartHeat1: "#fdb9cb",
      chartHeat2: "#fb7aa2",
      chartHeat3: "#de487f",
      chartHeat4: "#ad0d57",
    },
    dark: {
      chart: "#fd88ab",
      chartSoft: "#ca346e",
      chartHeat1: "#7a063b",
      chartHeat2: "#ad0d57",
      chartHeat3: "#d23d76",
      chartHeat4: "#fd88ab",
    },
  },
  {
    id: "amber",
    light: {
      chart: "#7f4e04",
      chartSoft: "#c37b10",
      chartHeat1: "#fdc07e",
      chartHeat2: "#e4921d",
      chartHeat3: "#b5710b",
      chartHeat4: "#7f4e04",
    },
    dark: {
      chart: "#f09919",
      chartSoft: "#9d6209",
      chartHeat1: "#583502",
      chartHeat2: "#7e4d04",
      chartHeat3: "#a9690a",
      chartHeat4: "#f09919",
    },
  },
  {
    id: "sage",
    light: {
      chart: "#45604a",
      chartSoft: "#75927a",
      chartHeat1: "#bbd2be",
      chartHeat2: "#8eab93",
      chartHeat3: "#6a876f",
      chartHeat4: "#45604a",
    },
    dark: {
      chart: "#96b49b",
      chartSoft: "#5b765f",
      chartHeat1: "#29432e",
      chartHeat2: "#445f49",
      chartHeat3: "#617e66",
      chartHeat4: "#96b49b",
    },
  },
]);

function hasId(id: string, item: { id: string }): boolean {
  return item.id === id;
}
export function findTheme(id: string): Theme | undefined {
  return themes.find(hasId.bind(null, id));
}
// An unknown theme ID shows Village of Hollows.
export function themeFor(id: string): Theme {
  const theme = findTheme(id) ?? findTheme("hollows");
  if (!theme) throw new Error("Village of Hollows is missing");
  return theme;
}
export function findChartAccent(id: string): ChartAccent | undefined {
  return chartAccents.find(hasId.bind(null, id));
}
// The chosen accent, or the accent of the theme when the settings choose
// none or an unknown one.
export function chartAccentFor(theme: Theme, id: string | null): ChartAccent {
  const accent =
    (id === null ? undefined : findChartAccent(id)) ??
    findChartAccent(theme.chartAccentId);
  if (!accent) throw new Error(`Unknown chart accent ${theme.chartAccentId}`);
  return accent;
}
export function chartColorsFor(theme: Theme, id: string | null): ChartColors {
  return chartAccentFor(theme, id)[theme.appearance];
}
