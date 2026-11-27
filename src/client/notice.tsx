import { X } from "lucide-react";
import { errorText } from "./copy";
import { t } from "./i18n";
import * as store from "./store";
import { IconButton } from "./ui/button";

export function Notice(props: { state: store.AppState }) {
  const notice = props.state.notice;
  if (notice.kind === "none") return null;
  return (
    <div
      className={`notice ${notice.kind}`}
      role={notice.kind === "error" ? "alert" : "status"}
    >
      <div>
        <p>
          {notice.kind === "error"
            ? errorText(store.locale(), notice.code)
            : t(notice.key)}
        </p>
        {notice.kind === "error" && notice.details.length > 0 && (
          <ul>{notice.details.map(detailRow)}</ul>
        )}
      </div>
      <IconButton action="dismiss" label={t("dismiss")}>
        <X size={17} />
      </IconButton>
    </div>
  );
}
function detailRow(detail: string, index: number) {
  return <li key={index}>{detail}</li>;
}
