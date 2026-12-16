import { useEffect, useRef, type ReactNode } from "react";
import { useI18n } from "@apollo/kit";
import { ArrowUpRight, X } from "lucide-react";
import { useRouter } from "../lib/router";
import { listHref } from "../lib/workspace-href";

/** Keeps the list mounted while a record is inspected, preserving its filters. */
export function RecordWorkspace({
  list,
  detail,
  base,
  wide = false,
}: {
  list: ReactNode;
  detail?: ReactNode;
  base: string;
  wide?: boolean;
}) {
  const { t } = useI18n();
  const { route, navigate, setQuery } = useRouter();
  const expanded = route.query.get("view") === "full";
  const detailRef = useRef<HTMLDivElement>(null);
  const id = route.segments[1];
  useEffect(() => {
    detailRef.current?.scrollTo(0, 0);
  }, [id]);
  const expand = () => setQuery({ view: "full" }, { replace: true });
  return (
    <div
      className={`record-workspace ${detail ? "record-split" : ""} ${expanded ? "record-expanded" : ""} ${wide ? "record-wide" : ""}`}
    >
      <div className="record-list">{list}</div>
      {detail && (
        <section className="record-inspector" aria-label={t("desktop.details")}>
          <div className="record-inspector-bar">
            <span>{t("desktop.details")}</span>
            <div>
              {!expanded && (
                <button
                  className="desktop-icon-button"
                  onClick={expand}
                  aria-label={t("desktop.expand")}
                  title={t("desktop.expand")}
                >
                  <ArrowUpRight aria-hidden />
                </button>
              )}
              <button
                className="desktop-icon-button"
                onClick={() => navigate(listHref(base, route.query))}
                aria-label={t("common.close")}
              >
                <X aria-hidden />
              </button>
            </div>
          </div>
          <div className="record-inspector-body" ref={detailRef}>
            {detail}
          </div>
        </section>
      )}
    </div>
  );
}
