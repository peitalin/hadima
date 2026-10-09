// Adapted from shadcn/ui's Base UI Drawer. Uses the app's semantic theme tokens.
// https://ui.shadcn.com/docs/components/base/drawer
import { Drawer as Primitive } from "@base-ui/react/drawer";
import type { ComponentProps } from "react";

export const Drawer = Primitive.Root;
export const DrawerTrigger = Primitive.Trigger;
export const DrawerClose = Primitive.Close;
export const DrawerTitle = Primitive.Title;
export const DrawerDescription = Primitive.Description;

export function DrawerContent({
  children,
  ...props
}: ComponentProps<typeof Primitive.Popup>) {
  return (
    <Primitive.Portal>
      <Primitive.Backdrop className="learning-drawer-overlay" />
      <Primitive.Viewport className="learning-drawer-viewport">
        <Primitive.Popup {...props} className="learning-drawer">
          <Primitive.Content className="learning-drawer-content">
            {children}
          </Primitive.Content>
        </Primitive.Popup>
      </Primitive.Viewport>
    </Primitive.Portal>
  );
}
