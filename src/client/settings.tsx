import {
  Check,
  ChevronDown,
  Cloud,
  Download,
  Settings as SettingsIcon,
  SunMoon,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import {
  chartAccentFor,
  chartAccents,
  themeFor,
  themes,
  type ChartAccent,
  type Theme,
} from "../domain/themes";
import type { CopyKey } from "./copy";
import { handleChange } from "./events";
import { t } from "./i18n";
import { MajikajaGuide } from "./majikaja-guide";
import { Notice } from "./notice";
import * as store from "./store";
import { Button } from "./ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerTitle,
  DrawerTrigger,
} from "./ui/drawer";

export function SettingsDrawer(props: { state: store.AppState }) {
  return (
    <Drawer swipeDirection="right">
      <DrawerTrigger className="nav-item" data-action="settings">
        <SettingsIcon size={17} aria-hidden="true" />
        <span className="nav-label">{t("settings")}</span>
      </DrawerTrigger>
      <DrawerContent>
        <header className="learning-drawer-header">
          <DrawerTitle>{t("settingsTitle")}</DrawerTitle>
          <DrawerClose className="drawer-close" aria-label={t("close")}>
            <X size={20} />
          </DrawerClose>
        </header>
        <div className="learning-drawer-body settings-drawer">
          <Notice state={props.state} />
          <MajikajaGuide kind="settings" />
          <Settings state={props.state} />
        </div>
      </DrawerContent>
    </Drawer>
  );
}
function Settings(props: { state: store.AppState }) {
  const settings = store.snapshot().settings;
  const busy = props.state.operation !== "idle";
  const theme = themeFor(settings.themeId);
  const chosen = chartAccentFor(theme, settings.chartAccentId);
  return (
    <div className="settings-grid">
      <section className="settings-panel">
        <h2>
          <SunMoon size={18} aria-hidden="true" />
          {t("theme")}
        </h2>
        <div className="theme-options" role="group" aria-label={t("theme")}>
          {themes.map(themeOption.bind(null, busy))}
        </div>
        <h2>{t("chartAccent")}</h2>
        <div
          className="theme-options accent-options"
          role="group"
          aria-label={t("chartAccent")}
          aria-describedby="chart-accent-help"
        >
          {chartAccents.map(accentOption.bind(null, busy, theme, chosen))}
        </div>
        <p className="small" id="chart-accent-help">
          {t("chartAccentHelp")}
        </p>
        <h2>{t("interfaceLanguage")}</h2>
        <div
          className="segmented"
          role="group"
          aria-label={t("interfaceLanguage")}
        >
          <Button
            action="locale"
            value="en"
            pressed={settings.locale === "en"}
            disabled={busy}
          >
            English
          </Button>
          <Button
            action="locale"
            value="fr"
            pressed={settings.locale === "fr"}
            disabled={busy}
          >
            Français
          </Button>
        </div>
        <p className="small">{t("answerLanguageHelp")}</p>
        <h2>{t("japaneseVoice")}</h2>
        <div className="actions">
          <div
            className="segmented"
            role="group"
            aria-label={t("japaneseVoice")}
          >
            <Button
              action="japanese-voice"
              value="Aoede"
              pressed={props.state.japaneseVoice === "Aoede"}
            >
              Aoede
            </Button>
            <Button
              action="japanese-voice"
              value="Charon"
              pressed={props.state.japaneseVoice === "Charon"}
            >
              Charon
            </Button>
          </div>
          <Button action="test-audio" className="secondary">
            <Volume2 size={17} />
            {t("testAudio")}
          </Button>
        </div>
        <label className="shuffle-option">
          <span>{t("pronounceNewCards")}</span>
          <input
            type="checkbox"
            role="switch"
            name="pronounce-new-cards"
            checked={props.state.pronounceNewCards}
            onChange={handleChange}
          />
        </label>
      </section>
      <section className="settings-panel backup-panel">
        <h2>
          <Cloud size={18} aria-hidden="true" />
          {t("backup")}
        </h2>
        <p className="small">{t("backupHelp")}</p>
        <div className="backup-actions">
          <Button action="export" className="secondary" disabled={busy}>
            <Download size={17} />
            {t(
              props.state.operation === "export" ? "exportWorking" : "download",
            )}
          </Button>
          <label className="secondary file-button">
            <Upload size={17} />
            {t("restore")}
            <input
              onChange={handleChange}
              type="file"
              name="backup-file"
              accept="application/json,.json"
              disabled={busy}
            />
          </label>
        </div>
        {props.state.backup.kind === "ready" && (
          <div className="restore-preview">
            <h3>{t("preview")}</h3>
            <p>
              {props.state.backup.value.collection.cards.length} {t("cards")} ·{" "}
              {props.state.backup.value.collection.reviews.length}{" "}
              {t("totalReviews")}
            </p>
            <p>{t("restoreWarning")}</p>
            <Button action="restore" className="primary" disabled={busy}>
              {t("restoreConfirm")}
            </Button>
            <Button action="cancel-restore" disabled={busy}>
              {t("cancel")}
            </Button>
          </div>
        )}
        <details className="reset-progress">
          <summary>
            <span>{t("resetProgress")}</span>
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <p>{t("resetWarning")}</p>
          <Button action="reset-progress" className="secondary" disabled={busy}>
            {t("resetProgress")}
          </Button>
        </details>
      </section>
    </div>
  );
}
const themeNames: Record<string, CopyKey> = {
  light: "themeLight",
  dark: "themeDark",
  hollows: "themeHollows",
};
function themeName(theme: Theme): string {
  const key = themeNames[theme.id];
  return key ? t(key) : theme.name;
}
function themeOption(busy: boolean, theme: Theme) {
  const selected = store.snapshot().settings.themeId === theme.id;
  return (
    <Button
      key={theme.id}
      action="theme"
      value={theme.id}
      className="theme-option"
      pressed={selected}
      disabled={busy}
    >
      <span
        className="theme-preview"
        aria-hidden="true"
        style={{ background: theme.colors.frame }}
      >
        <span style={{ background: theme.colors.surface }} />
        <span style={{ background: theme.colors.primary }} />
        <span style={{ background: theme.colors.accent }} />
      </span>
      <span>{themeName(theme)}</span>
      {selected && <Check size={14} aria-hidden="true" />}
    </Button>
  );
}
const accentNames: Record<string, CopyKey> = {
  blue: "chartAccentBlue",
  teal: "chartAccentTeal",
  violet: "chartAccentViolet",
  rose: "chartAccentRose",
  amber: "chartAccentAmber",
  sage: "chartAccentSage",
};
// The preview shows the heatmap levels of the current theme as rising bars.
function accentOption(
  busy: boolean,
  theme: Theme,
  chosen: ChartAccent,
  accent: ChartAccent,
) {
  const selected = chosen.id === accent.id;
  const colors = accent[theme.appearance];
  const key = accentNames[accent.id];
  return (
    <Button
      key={accent.id}
      action="chart-accent"
      value={accent.id}
      className="theme-option"
      pressed={selected}
      disabled={busy}
    >
      <span className="accent-preview" aria-hidden="true">
        <span style={{ background: colors.chartHeat1 }} />
        <span style={{ background: colors.chartHeat2 }} />
        <span style={{ background: colors.chartHeat3 }} />
        <span style={{ background: colors.chartHeat4 }} />
      </span>
      <span>{key ? t(key) : accent.id}</span>
      {selected && <Check size={14} aria-hidden="true" />}
    </Button>
  );
}
