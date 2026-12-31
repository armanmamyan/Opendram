import { aiDriver, type AiDriverId } from "../../../../shared/ai";

type T = (key: string, vars?: Record<string, string | number>) => string;

export interface RuntimeField {
  key: "binaryPath" | "homePath" | "shadowHomePath" | "launchArgs";
  label: string;
  hint: string;
  placeholder: string;
}

/** The runtime settings one tool understands, in the order shown. */
export function runtimeFields(driver: AiDriverId, t: T): RuntimeField[] {
  const info = aiDriver(driver);
  return [
    {
      key: "binaryPath",
      label: t("ai.field.binary"),
      hint: t("ai.field.binaryHint", { name: info.label }),
      placeholder: info.binary,
    },
    ...(info.home
      ? [
          {
            key: "homePath" as const,
            label: t("ai.field.home", { env: info.home.env }),
            hint: t("ai.field.homeHint", { name: info.label }),
            placeholder: info.home.placeholder,
          },
        ]
      : []),
    ...(info.shadowHome
      ? [
          {
            key: "shadowHomePath" as const,
            label: t("ai.field.shadow"),
            hint: t("ai.field.shadowHint"),
            placeholder: info.shadowHome,
          },
        ]
      : []),
    {
      key: "launchArgs",
      label: t("ai.field.args"),
      hint: t("ai.field.argsHint", { command: info.launchTarget }),
      placeholder: "",
    },
  ];
}
