import { useCallback } from "react";
import { driver, type DriveStep } from "driver.js";
import { useI18n } from "@apollo/kit";
import { SEED_IDS } from "@apollo/engine/schema";
import { call, isElectron } from "../lib/casp";
import { useApp } from "../lib/store";
import { useRouter } from "../lib/router";

export function useTour() {
  const { t } = useI18n();
  const { workspace } = useApp();
  const { navigate } = useRouter();

  return useCallback(
    ({ seedInstalled }: { seedInstalled: boolean }) => {
      const customer = `/subjects/${SEED_IDS.personA}?tab=wallets`;
      const transactions = `/transactions?subject=${SEED_IDS.personA}`;
      const plan = [
        ["vault-name", "step1", "/"],
        ...(isElectron
          ? [["team", "step9", "/settings?section=team"] as const]
          : []),
        ["rail-subjects", "step2", "/subjects"],
        ...(seedInstalled
          ? ([
              ["subject-kyc", "kyc", "/subjects"],
              ["subject-tabs", "step3", customer],
              ["attach-wallet", "step4", customer],
              ["tx-table", "step5", transactions],
              ["tx-detail", "step6", transactions + "&open=first"],
            ] as const)
          : ([
              ["new-user-button", "kyc", "/subjects"],
              ["rail-transactions", "step5", "/transactions"],
            ] as const)),
        ["rail-exports", "step7", "/exports"],
        ["help-ai", "step8", "/help?section=ai"],
      ] as const;
      let sequence = 0;
      // Driver resolves its target before highlighting. Wait for the route and
      // any async record view on both Next and Back, including slow workspaces.
      async function move(index: number) {
        const target = plan[index];
        if (!target) return;
        const request = ++sequence;
        navigate(target[2]);
        for (let attempt = 0; attempt < 20; attempt++) {
          await new Promise((resolve) => setTimeout(resolve, 75));
          if (request !== sequence) return;
          if (document.querySelector(`[data-tour="${target[0]}"]`)) break;
        }
        if (tour.isActive()) tour.moveTo(index);
        else tour.drive(index);
      }
      const steps: DriveStep[] = plan.map(([id, key], index) => ({
        element: `[data-tour="${id}"]`,
        popover: {
          title: t(`tour.${key}.title`),
          description:
            key === "step9" && workspace
              ? t("workspace.guide.work")
              : t(`tour.${key}.body`),
          onNextClick: () => {
            if (index === plan.length - 1) tour.destroy();
            else void move(index + 1);
          },
          onPrevClick: () => void move(index - 1),
        },
      }));
      const tour = driver({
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
          sequence++;
          if (!workspace)
            void call("tour.completed.set", { completed: true }).catch(
              () => undefined,
            );
          document.getElementById("main")?.focus();
          navigate("/");
        },
      });
      void move(0);
    },
    [t, navigate, workspace],
  );
}
