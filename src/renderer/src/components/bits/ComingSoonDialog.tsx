import { useState } from "react";
import { useI18n } from "@apollo/kit";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { call } from "../../lib/casp";
import { Checkbox } from "../controls";

/** Upgrade / Adjust plan / Invite members all land here in v1. */
export function ComingSoonDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { t } = useI18n();
  const [notify, setNotify] = useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("comingSoon.title")}</DialogTitle>
          <DialogDescription>{t("comingSoon.body")}</DialogDescription>
        </DialogHeader>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={notify}
            onCheckedChange={(v) => {
              const on = v === true;
              setNotify(on);
              void call("interest.upgrade.set", { interested: on }).catch(
                () => undefined,
              );
            }}
          />
          {t("comingSoon.notify")}
        </label>
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>
            {t("common.close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
