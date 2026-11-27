import { Toaster } from "sonner";

// Short confirmations, such as saved preferences, appear as toasts at the
// bottom of the window. Errors and study messages stay in the page.
export function Toasts() {
  return (
    <Toaster
      position="bottom-center"
      toastOptions={{ className: "app-toast" }}
    />
  );
}
