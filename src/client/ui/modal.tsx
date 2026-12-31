import {
  useLayoutEffect,
  useRef,
  type MouseEvent,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
} from "react";
import { X } from "lucide-react";
import { t } from "../i18n";
import * as store from "../store";
import { Button } from "./button";

function syncModal(
  ref: RefObject<HTMLDialogElement | null>,
  open: boolean,
): void {
  const dialog = ref.current;
  if (!dialog) return;
  if (open && !dialog.open) dialog.showModal();
  if (!open && dialog.open) dialog.close();
}
function dismissOutside(
  closeAction: string,
  event: MouseEvent<HTMLDialogElement>,
): void {
  if (event.target !== event.currentTarget) return;
  const bounds = event.currentTarget.getBoundingClientRect();
  if (
    event.clientX < bounds.left ||
    event.clientX > bounds.right ||
    event.clientY < bounds.top ||
    event.clientY > bounds.bottom
  )
    void store.action(closeAction, "");
}
function cancelModal(
  closeAction: string,
  event: SyntheticEvent<HTMLDialogElement>,
): void {
  event.preventDefault();
  void store.action(closeAction, "");
}
// A dialog whose open state is in the store. Escape, the close button and a
// click outside run the close action.
export function Modal(props: {
  id: string;
  open: boolean;
  title: string;
  closeAction: string;
  closeDisabled?: boolean;
  className: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // The dialog opens before the effects of its content, which can scroll it.
  useLayoutEffect(syncModal.bind(null, ref, props.open), [props.open]);
  return (
    <dialog
      ref={ref}
      className={`modal ${props.className}`}
      aria-labelledby={`${props.id}-title`}
      onClick={dismissOutside.bind(null, props.closeAction)}
      onCancel={cancelModal.bind(null, props.closeAction)}
    >
      <div className="deck-search-heading">
        <h2 id={`${props.id}-title`}>{props.title}</h2>
        <Button
          action={props.closeAction}
          className="icon-button"
          label={t("close")}
          disabled={props.closeDisabled ?? false}
        >
          <X size={18} />
        </Button>
      </div>
      {props.open && props.children}
    </dialog>
  );
}
