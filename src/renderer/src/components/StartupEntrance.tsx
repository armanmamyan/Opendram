import { useEffect, useState, type ReactNode } from "react";
import { useI18n } from "@apollo/kit";
import { useApp } from "../lib/store";
import { BrandLogo } from "./BrandLogo";

/** Cosmetic entrance only: readiness and interaction never wait for animation. */
export function StartupEntrance({ children }: { children: ReactNode }) {
  const { ready } = useApp();
  const { t } = useI18n();
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (!ready) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finishIfReduced = () => {
      if (preference.matches) setFinished(true);
    };
    finishIfReduced();
    preference.addEventListener("change", finishIfReduced);
    // Also clean up when animations are disabled or an animation event is lost.
    const timeout = window.setTimeout(() => setFinished(true), 520);
    return () => {
      window.clearTimeout(timeout);
      preference.removeEventListener("change", finishIfReduced);
    };
  }, [ready]);

  return (
    <div className="startup-entrance" data-startup-ready={ready}>
      {ready ? <div className="startup-content">{children}</div> : null}
      {!finished ? (
        <div
          className="startup-cover titlebar-drag"
          data-leaving={ready}
          aria-hidden={ready ? true : undefined}
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget && ready)
              setFinished(true);
          }}
        >
          <div className="startup-brand">
            <BrandLogo className="w-48" />
            <div className="startup-loading" role="status">
              <span>{t("common.loading")}</span>
              <span className="startup-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
