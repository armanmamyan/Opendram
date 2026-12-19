import { useCallback } from "react";
import { driver, type DriveStep, type Driver } from "driver.js";
import { useI18n } from "@apollo/kit";
import { SEED_IDS } from "@apollo/engine/schema";
import { useApp } from "../lib/store";
import { call } from "../lib/casp";
import { useRouter } from "../lib/router";

/** Landing Help article the last step opens (opendram website /help/kyc-new-user). */
export const KYC_GUIDE_SLUG = "kyc-new-user";

interface KycStep {
  /** `data-tour` target; null = a centered popover. */
  el: string | null;
  /** Screen to show before highlighting (navigated first, then awaited). */
  route?: string;
  n: number;
}

/**
 * The KYC & Sumsub tour. Desktop KYC help lives here rather than in in-app
 * articles; the full guides with diagrams are on the landing Help pages.
 * Unlike a plain onHighlightStarted navigation, each move navigates first
 * and waits for the target to render, so every step lands on its element.
 */
export function useKycTour() {
  const { t, locale } = useI18n();
  const { workspace } = useApp();
  const { navigate } = useRouter();

  return useCallback(
    (opts: { seedInstalled: boolean; returnTo?: string }) => {
      const allSteps: KycStep[] = [
        {
          el: '[data-tour="kyc-sumsub"]',
          route: "/settings?section=sumsub",
          n: 1,
        },
        {
          el: '[data-tour="kyc-default-method"]',
          route: "/settings?section=kyc-default",
          n: 2,
        },
        {
          el: '[data-tour="desk-role"]',
          route: "/settings?section=desk-role",
          n: 3,
        },
        { el: '[data-tour="new-user-button"]', route: "/subjects", n: 4 },
        { el: null, n: 5 },
        opts.seedInstalled
          ? {
              el: '[data-tour="kyc-panel"]',
              route: `/subjects/${SEED_IDS.personA}`,
              n: 6,
            }
          : { el: '[data-tour="new-user-button"]', route: "/subjects", n: 6 },
        { el: '[data-tour="tx-kyc-gate"]', route: "/transactions/new", n: 7 },
        { el: null, n: 8 },
      ];

      const plan = allSteps.filter(({ n }) => {
        if (n === 3) return !workspace;
        if (n < 3) return !workspace || workspace.profile.role === "owner";
        return true;
      });
      const settle = async (s: KycStep | undefined) => {
        if (!s?.route) return;
        navigate(s.route);
        for (let i = 0; i < 20; i++) {
          await new Promise((r) => setTimeout(r, 100));
          if (!s.el || document.querySelector(s.el)) break;
        }
        if (s.el)
          document.querySelector(s.el)?.scrollIntoView({ block: "center" });
      };
      // `d` is created below; the callbacks only run after drive() starts.
      const moveTo = async (index: number) => {
        await settle(plan[index]);
        d.moveTo(index);
      };

      const steps: DriveStep[] = plan.map((s, i) => ({
        ...(s.el ? { element: s.el } : {}),
        popover: {
          title: t(`tourKyc.step${s.n}.title`),
          description: t(`tourKyc.step${s.n}.body`),
          onNextClick: () => {
            if (i === plan.length - 1) d.destroy();
            else void moveTo(i + 1);
          },
          onPrevClick: () => void moveTo(i - 1),
          ...(s.n === 8
            ? {
                onPopoverRender: (popover) => {
                  const btn = document.createElement("button");
                  btn.type = "button";
                  btn.className = "driver-popover-guide-btn";
                  btn.textContent = t("tourKyc.openGuide");
                  btn.onclick = () =>
                    void call("host.openHelp", {
                      slug: KYC_GUIDE_SLUG,
                      locale: locale as "hy" | "ru" | "en",
                    });
                  popover.footerButtons.prepend(btn);
                },
              }
            : {}),
        },
      }));

      const d: Driver = driver({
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
          (document.getElementById("main") as HTMLElement | null)?.focus();
          navigate(opts.returnTo ?? "/settings?section=sumsub");
        },
      });
      void settle(plan[0]).then(() => d.drive());
    },
    [t, locale, navigate, workspace],
  );
}
