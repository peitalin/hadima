import type { ReactNode } from "react";
import { Select as BaseSelect } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";

export type SelectOption = { value: string; label: string };

// A select with the app's own list in place of the list of the system. The
// trigger takes the id, so a label can point at it. With a name, the value
// goes into the form data.
export function Select(props: {
  id: string;
  options: SelectOption[];
  name?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  // The trigger looks like a field unless a class replaces that look.
  className?: string;
  // Content before the value, inside the trigger.
  lead?: ReactNode;
  // The name of the field, when no label element points at the id.
  label?: string;
}) {
  return (
    <BaseSelect.Root
      id={props.id}
      name={props.name}
      items={props.options}
      value={props.value}
      defaultValue={props.defaultValue}
      onValueChange={
        props.onValueChange && changed.bind(null, props.onValueChange)
      }
      disabled={props.disabled}
    >
      <BaseSelect.Trigger
        className={props.className ?? "select-trigger"}
        aria-label={props.label}
      >
        {props.lead}
        <BaseSelect.Value className="select-value" />
        <BaseSelect.Icon className="select-icon">
          <ChevronDown size={15} aria-hidden="true" />
        </BaseSelect.Icon>
      </BaseSelect.Trigger>
      <BaseSelect.Portal>
        <BaseSelect.Positioner
          className="select-positioner"
          alignItemWithTrigger={false}
          sideOffset={6}
          collisionPadding={12}
        >
          <BaseSelect.Popup className="select-popup">
            <BaseSelect.List className="select-list">
              {props.options.map(selectItem)}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  );
}
function changed(
  onValueChange: (value: string) => void,
  value: string | null,
): void {
  onValueChange(value ?? "");
}
function selectItem(option: SelectOption) {
  return (
    <BaseSelect.Item
      key={option.value}
      value={option.value}
      data-value={option.value}
      className="select-item"
    >
      <BaseSelect.ItemText>{option.label}</BaseSelect.ItemText>
      <BaseSelect.ItemIndicator className="select-item-check">
        <Check size={14} aria-hidden="true" />
      </BaseSelect.ItemIndicator>
    </BaseSelect.Item>
  );
}
