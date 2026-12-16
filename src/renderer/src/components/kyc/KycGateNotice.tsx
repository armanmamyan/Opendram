import { useState } from "react";
import { useI18n } from "@apollo/kit";
import type { Subject } from "@apollo/engine/schema";
import { Button } from "@/components/ui/button";
import { Lock, ShieldCheck } from "lucide-react";
import { enumLabel } from "../../i18n";
import { useApp } from "../../lib/store";
import { useLocale } from "../bits";
import { KycOverrideDialog } from "./KycOverrideDialog";

/**
 * Booking gate (spec §5, §7.8). Operators see the lock and the real status;
 * compliance/owner can approve with an override — a KYC event first, then
 * the trade. The engine enforces the same rule on tx.post.
 */
export function KycGateNotice({
  subject,
  onOpenUser,
}: {
  subject: Pick<Subject, "id" | "displayName" | "kycStatus">;
  onOpenUser: () => void;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const { settings } = useApp();
  const [open, setOpen] = useState(false);
  const role = settings?.deskRole ?? "owner";
  const canOverride = role === "owner" || role === "compliance";
  return (
    <div
      role="status"
      className="border-warning/40 bg-warning/10 col-span-2 space-y-2 rounded-md border px-3 py-2 text-sm"
    >
      <div className="flex items-start gap-2">
        <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-medium">
            {t("kyc.gate.locked", {
              status: enumLabel(subject.kycStatus, locale),
            })}
          </p>
          {!canOverride ? (
            <p className="text-muted-foreground text-xs">
              {t("kyc.gate.operator")}
            </p>
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap gap-2 pl-6">
        {canOverride ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setOpen(true)}
          >
            <ShieldCheck aria-hidden /> {t("kyc.gate.override")}
          </Button>
        ) : null}
        <Button type="button" size="sm" variant="ghost" onClick={onOpenUser}>
          {t("kyc.gate.openUser")}
        </Button>
      </div>
      <KycOverrideDialog
        open={open}
        onOpenChange={setOpen}
        subjectId={subject.id}
        subjectName={subject.displayName}
      />
    </div>
  );
}
