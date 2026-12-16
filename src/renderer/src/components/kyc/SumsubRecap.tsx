import { useI18n } from "@apollo/kit";
import type { SumsubConnection } from "@apollo/engine/schema";
import { EnvBadge } from "./EnvBadge";

/** Spec §3.3 "Sumsub": read-only recap — nothing to choose per user. */
export function SumsubRecap({
  connection,
  email,
  phone,
}: {
  connection: SumsubConnection;
  email?: string;
  phone?: string;
}) {
  const { t } = useI18n();
  const hints = [email, phone].filter(Boolean).join(" · ");
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5 text-sm">
      <dt className="text-muted-foreground text-xs">
        {t("kyc.recap.connection")}
      </dt>
      <dd className="flex items-center gap-2">
        {connection.displayName}
        <EnvBadge env={connection.environment} />
      </dd>
      <dt className="text-muted-foreground text-xs">{t("kyc.recap.level")}</dt>
      <dd className="mono text-xs">{connection.levelName}</dd>
      <dt className="text-muted-foreground text-xs">{t("kyc.recap.sends")}</dt>
      <dd className="text-xs">{hints || t("kyc.recap.none")}</dd>
      <dd className="text-muted-foreground col-span-2 text-xs">
        {t("kyc.recap.ttl")}
      </dd>
    </dl>
  );
}
