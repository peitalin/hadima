import type { ReactNode } from "react";

// Buttons carry a data-action. The app's root click handler runs the action.
export type ButtonProps = {
  action: string;
  children?: ReactNode;
  value?: string;
  className?: string;
  disabled?: boolean;
  label?: string;
  pressed?: boolean;
  current?: boolean;
  title?: string;
  describedBy?: string;
};
export function Button(props: ButtonProps) {
  return (
    <button
      type="button"
      data-action={props.action}
      data-value={props.value}
      className={props.className}
      disabled={props.disabled}
      aria-label={props.label}
      aria-pressed={props.pressed}
      aria-current={props.current ? "page" : undefined}
      aria-describedby={props.describedBy}
      title={props.title}
    >
      {props.children}
    </button>
  );
}
export function IconButton(props: ButtonProps) {
  return (
    <Button {...props} className={`icon-button ${props.className ?? ""}`} />
  );
}
