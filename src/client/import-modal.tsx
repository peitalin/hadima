import {
  useEffect,
  useRef,
  type MouseEvent,
  type RefObject,
  type SyntheticEvent,
} from "react";
import { ArrowRight, FolderOpen, LoaderCircle, Upload, X } from "lucide-react";
import type { CopyKey } from "./copy";
import { handleChange } from "./events";
import { t } from "./i18n";
import { MajikajaGuide } from "./majikaja-guide";
import { Notice } from "./notice";
import * as store from "./store";
import { Button } from "./ui/button";

function syncImportModal(
  ref: RefObject<HTMLDialogElement | null>,
  open: boolean,
): void {
  const dialog = ref.current;
  if (!dialog) return;
  if (open && !dialog.open) dialog.showModal();
  if (!open && dialog.open) dialog.close();
}
function dismissImport(event: MouseEvent<HTMLDialogElement>): void {
  if (event.target !== event.currentTarget) return;
  const bounds = event.currentTarget.getBoundingClientRect();
  if (
    event.clientX < bounds.left ||
    event.clientX > bounds.right ||
    event.clientY < bounds.top ||
    event.clientY > bounds.bottom
  )
    void store.action("close-import", "");
}
function cancelImportModal(event: SyntheticEvent<HTMLDialogElement>): void {
  event.preventDefault();
  void store.action("close-import", "");
}
export function ImportModal({ state }: { state: store.AppState }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(syncImportModal.bind(null, ref, state.importOpen), [
    state.importOpen,
  ]);
  const busy =
    state.import.kind === "reading" || state.import.kind === "applying";
  return (
    <dialog
      ref={ref}
      className="import-modal"
      aria-labelledby="import-title"
      onClick={dismissImport}
      onCancel={cancelImportModal}
    >
      <div className="deck-search-heading">
        <h2 id="import-title">{t("importTitle")}</h2>
        <Button
          action="close-import"
          className="icon-button"
          label={t("close")}
          disabled={busy}
        >
          <X size={18} />
        </Button>
      </div>
      {state.importOpen && (
        <>
          <Notice state={state} />
          <ImportPage state={state} />
        </>
      )}
    </dialog>
  );
}
function ImportPage(props: { state: store.AppState }) {
  const importing = props.state.import;
  return (
    <section className="import-panel">
      <MajikajaGuide kind="import" />
      <p className="small">{t("importHelp")}</p>
      {importing.kind === "choose" ? (
        <div className="file-choices">
          <label className="primary file-button">
            <Upload size={16} />
            {t("chooseFiles")}
            <input
              onChange={handleChange}
              type="file"
              name="import-files"
              multiple
              accept=".md,.mp3,.wav,.m4a,.png,.jpg,.jpeg,.webp"
            />
          </label>
          <label className="secondary file-button">
            <FolderOpen size={17} />
            {t("chooseFolder")}
            <input
              onChange={handleChange}
              type="file"
              name="import-files"
              multiple
              {...directoryAttributes}
            />
          </label>
        </div>
      ) : importing.kind === "reading" ? (
        <p role="status">
          <LoaderCircle className="spin" size={18} />
          {t("fileReading")}
        </p>
      ) : (
        <ImportPreviewView state={props.state} />
      )}
    </section>
  );
}
const directoryAttributes = { webkitdirectory: "", directory: "" };
function ImportPreviewView(props: { state: store.AppState }) {
  const importing = props.state.import;
  if (importing.kind !== "preview" && importing.kind !== "applying")
    return null;
  const counts = {
    add: 0,
    edit: 0,
    move: 0,
    archive: 0,
    reactivate: 0,
    unchanged: 0,
  };
  for (const change of importing.preview.changes) counts[change.kind]++;
  return (
    <div className="import-preview">
      <h2>{t("preview")}</h2>
      <p>{t("importReady")}</p>
      <div className="import-counts">
        {Object.entries(counts).map(importCount)}
      </div>
      <ul className="import-changes" tabIndex={0} aria-label={t("preview")}>
        {importing.preview.changes.map(importChange)}
      </ul>
      <div className="actions">
        <Button
          action="cancel-import"
          className="text-button"
          disabled={importing.kind === "applying"}
        >
          {t("cancel")}
        </Button>
        <Button
          action="preview-import"
          className="secondary"
          disabled={importing.kind === "applying"}
        >
          {t("preview")}
        </Button>
        <Button
          action="apply-import"
          className="primary"
          disabled={importing.kind === "applying"}
        >
          {t(importing.kind === "applying" ? "importApplying" : "apply")}
          <ArrowRight size={16} />
        </Button>
      </div>
    </div>
  );
}
function importCount(entry: [string, number]) {
  return (
    <div key={entry[0]}>
      <strong>{entry[1]}</strong>
      <small>{t(importChangeKey(entry[0]))}</small>
    </div>
  );
}
function importChange(change: { cardId: string; kind: string }) {
  return (
    <li key={change.cardId}>
      <code>{change.cardId}</code>
      <span>{t(importChangeKey(change.kind))}</span>
    </li>
  );
}
function importChangeKey(value: string): CopyKey {
  switch (value) {
    case "add":
    case "edit":
    case "move":
    case "archive":
    case "reactivate":
    case "unchanged":
      return value;
    default:
      throw new Error("Unknown import change");
  }
}
