import { useI18n } from "@apollo/kit";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { useApp } from "../../lib/store";
import { CustomFieldRow } from "./CustomFieldRow";
import { blankDraft, type CustomFieldDraft } from "./pack-catalog";

export function CustomFieldsEditor({
  drafts,
  onChange,
}: {
  drafts: CustomFieldDraft[];
  onChange: (next: CustomFieldDraft[]) => void;
}) {
  const { t } = useI18n();
  const { naming } = useApp();
  const subjectLabel = naming?.subject ?? t("nav.subjects");
  const transactionLabel = naming?.transaction ?? t("nav.transactions");
  const walletLabel = naming?.wallet ?? t("nav.wallets");
  return (
    <div className="space-y-3">
      <p className="text-muted-foreground text-xs">
        {t("settings.pack.removeHint")}
      </p>
      {drafts.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          {t("settings.pack.empty")}
        </p>
      ) : (
        drafts.map((draft) => (
          <CustomFieldRow
            key={draft.id}
            draft={draft}
            subjectLabel={subjectLabel}
            transactionLabel={transactionLabel}
            walletLabel={walletLabel}
            onChange={(next) =>
              onChange(
                drafts.map((item) => (item.id === next.id ? next : item)),
              )
            }
            onRemove={() =>
              onChange(drafts.filter((item) => item.id !== draft.id))
            }
          />
        ))
      )}
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => onChange([...drafts, blankDraft()])}
      >
        <Plus aria-hidden /> {t("settings.pack.addField")}
      </Button>
    </div>
  );
}
