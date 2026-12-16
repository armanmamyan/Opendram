import { useCallback } from "react";
import { driver, type DriveStep } from "driver.js";
import { useI18n } from "@apollo/kit";
import { SEED_IDS } from "@apollo/engine/schema";
import { call } from "../lib/casp";
import { useRouter } from "../lib/router";

/**
 * The nine-step product tour (Driver.js, MIT). Steps navigate between screens
 * and target `data-tour` attributes. Skippable; restart from Help.
 */
export function useTour() {
  const { t } = useI18n();
  const { navigate } = useRouter();

  return useCallback(
    (opts: { seedInstalled: boolean }) => {
      const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));
      const go = async (to: string) => {
        navigate(to);
        await wait();
      };
      const step = (
        el: string,
        key: string,
        before?: () => Promise<void>,
      ): DriveStep => ({
        element: el,
        popover: {
          title: t(`tour.${key}.title`),
          description: t(`tour.${key}.body`),
        },
        ...(before ? { onHighlightStarted: () => void before() } : {}),
      });
      const seedSubject = opts.seedInstalled
        ? `/subjects/${SEED_IDS.personA}`
        : "/subjects";
      const steps: DriveStep[] = [
        step('[data-tour="vault-name"]', "step1", () => go("/")),
        step('[data-tour="rail-subjects"]', "step2", () => go("/subjects")),
        step('[data-tour="subject-kyc"]', "kyc", () => go("/subjects")),
        step('[data-tour="subject-tabs"]', "step3", () =>
          go(`${seedSubject}?tab=wallets`),
        ),
        step('[data-tour="attach-wallet"]', "step4"),
        step('[data-tour="tx-table"]', "step5", () =>
          go(
            opts.seedInstalled
              ? `/transactions?subject=${SEED_IDS.personA}`
              : "/transactions",
          ),
        ),
        step('[data-tour="tx-detail"]', "step6", () =>
          go(
            opts.seedInstalled
              ? `/transactions?subject=${SEED_IDS.personA}&open=first`
              : "/transactions",
          ),
        ),
        step('[data-tour="rail-exports"]', "step7", () => go("/exports")),
        step('[data-tour="help-ai"]', "step8", () => go("/help?section=ai")),
        step('[data-tour="plan-buttons"]', "step9", () =>
          go("/settings?section=plan"),
        ),
      ];
      const d = driver({
        showProgress: true,
        progressText: t("tour.progress", {
          current: "{{current}}",
          total: "{{total}}",
        }),
        nextBtnText: t("tour.next"),
        prevBtnText: t("tour.prev"),
        doneBtnText: t("tour.done"),
        allowClose: true,
        smoothScroll: true,
        stagePadding: 6,
        steps,
        onDestroyed: () => {
          void call("tour.completed.set", { completed: true }).catch(
            () => undefined,
          );
          // Return focus to the document so the tour never traps it.
          (document.getElementById("main") as HTMLElement | null)?.focus();
          navigate("/");
        },
      });
      void go("/").then(() => d.drive());
    },
    [t, navigate],
  );
}
