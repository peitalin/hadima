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
  // Word glosses: each Japanese chunk and its English meaning share a colour.
  gloss1: color,
  gloss2: color,
  gloss3: color,
  gloss4: color,
  gloss5: color,
});
const accentColors = z.strictObject({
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
// tint and text on a fill keep at least 4.5:1. The gloss colours are red,
// blue, green, orange and purple, with at least 4.5:1 on the card surface.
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
  gloss1: "#d62828",
  gloss2: "#1d62c9",
  gloss3: "#18804a",
  gloss4: "#b35c00",
  gloss5: "#7c3aed",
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
  gloss1: "#ff7b7b",
  gloss2: "#82b4ff",
  gloss3: "#6fd49a",
  gloss4: "#ffb45e",
  gloss5: "#c4a3ff",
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
  gloss1: "#d62828",
  gloss2: "#1d62c9",
  gloss3: "#18804a",
  gloss4: "#b35c00",
  gloss5: "#7c3aed",
};

export const themes: Theme[] = z.array(themeSchema).parse([
  {
    id: "light",
    name: "Light",
    appearance: "light",
    colors: {
      ...light,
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
      primary: "#45604a",
      onPrimary: "#fff9ee",
      selected: "#e4e8d5",
      onSelected: "#3d5141",
      accent: "#d99aa9",
    },
    chartAccentId: "sage",
  },
]);

// Blue, Teal, Violet, Rose, and Amber use the Radix scales as oklch.fyi lists
// them (Blue, Teal, Purple, Pink, Amber), mapped into sRGB. A light theme
// takes steps 11 and 9 for the marks and steps 7, 9, 11, 12 for the heatmap.
// A dark theme takes steps 11 and 9 for the marks and steps 5, 7, 9, 11 for
// the heatmap. Light Amber takes one step darker (10, and 8 to start the
// heatmap), because yellow hues are light. Each scale keeps one hue and steps
// by lightness, so the levels stay apart with every colour vision type.
// Marks keep at least 3:1 against the surface of every theme, except the soft
// Amber mark on Village of Hollows (2.9:1). Heatmap levels keep at least
// 1.28:1 between neighbours, from the empty day to the darkest level. Sage is
// not a Radix scale: it uses the moss of Village of Hollows.
export const chartAccents: ChartAccent[] = z.array(chartAccentSchema).parse([
  {
    id: "blue",
    light: {
      chart: "#005ca7",
      chartSoft: "#048af5",
      chartHeat1: "#a2cdfe",
      chartHeat2: "#048af5",
      chartHeat3: "#005ca7",
      chartHeat4: "#033c6f",
    },
    dark: {
      chart: "#aad1fe",
      chartSoft: "#048af5",
      chartHeat1: "#004179",
      chartHeat2: "#0162b1",
      chartHeat3: "#048af5",
      chartHeat4: "#aad1fe",
    },
  },
  {
    id: "teal",
    light: {
      chart: "#02675a",
      chartSoft: "#019b88",
      chartHeat1: "#45dfc6",
      chartHeat2: "#019b88",
      chartHeat3: "#02675a",
      chartHeat4: "#02443b",
    },
    dark: {
      chart: "#70e2cd",
      chartSoft: "#019b88",
      chartHeat1: "#00493f",
      chartHeat2: "#016e60",
      chartHeat3: "#019b88",
      chartHeat4: "#70e2cd",
    },
  },
  {
    id: "violet",
    light: {
      chart: "#6645a9",
      chartSoft: "#966eee",
      chartHeat1: "#cfc1ff",
      chartHeat2: "#966eee",
      chartHeat3: "#6645a9",
      chartHeat4: "#412f6b",
    },
    dark: {
      chart: "#d2c5ff",
      chartSoft: "#966eee",
      chartHeat1: "#482d7d",
      chartHeat2: "#6c45b7",
      chartHeat3: "#966eee",
      chartHeat4: "#d2c5ff",
    },
  },
  {
    id: "rose",
    light: {
      chart: "#953175",
      chartSoft: "#d555aa",
      chartHeat1: "#ffb1df",
      chartHeat2: "#d555aa",
      chartHeat3: "#953175",
      chartHeat4: "#60234b",
    },
    dark: {
      chart: "#ffb6e1",
      chartSoft: "#d555aa",
      chartHeat1: "#6c1e53",
      chartHeat2: "#9f2e7b",
      chartHeat3: "#d555aa",
      chartHeat4: "#ffb6e1",
    },
  },
  {
    id: "amber",
    light: {
      chart: "#926202",
      chartSoft: "#c98803",
      chartHeat1: "#ffbb54",
      chartHeat2: "#c98803",
      chartHeat3: "#926202",
      chartHeat4: "#5e3d00",
    },
    dark: {
      chart: "#ffd49a",
      chartSoft: "#e09804",
      chartHeat1: "#5c3c00",
      chartHeat2: "#865902",
      chartHeat3: "#e09804",
      chartHeat4: "#ffd49a",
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
