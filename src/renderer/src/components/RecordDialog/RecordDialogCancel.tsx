import { useContext } from "react";
import { useI18n } from "@apollo/kit";
import { Button } from "@/components/ui/button";
import { CloseContext } from "./close-context";

export function RecordDialogCancel() {
  const close = useContext(CloseContext);
  const { t } = useI18n();
  return (
    <Button type="button" variant="ghost" onClick={close}>
      {t("common.cancel")}
    </Button>
  );
}
