import { Toaster } from "sonner";

// Short confirmations, such as saved preferences, appear as toasts at the
// bottom of the window. Errors and study messages stay in the page. In a study
// session they appear at the top, because the answers and ratings are below.
export function Toasts(props: { session: boolean }) {
  return (
    <Toaster
      position={props.session ? "top-center" : "bottom-center"}
      toastOptions={{ className: "app-toast" }}
    />
  );
}
