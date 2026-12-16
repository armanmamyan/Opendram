import { useEffect, useState, useTransition } from "react";
import { useI18n } from "@apollo/kit";
import { Button } from "@/components/ui/button";
import {
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { EngineFailure } from "@apollo/engine/protocol";
import {
  RecordDialog,
  RecordDialogCancel,
  RecordDialogContent,
} from "../RecordDialog";
import { ErrorBanner, failureOf } from "../bits";
import { call } from "../../lib/casp";
import { useApp } from "../../lib/store";
import { BuiltinFieldRules } from "./BuiltinFieldRules";
import { CustomFieldsEditor } from "./CustomFieldsEditor";
import {
  draftFromField,
  draftToField,
  rulesFromPack,
  type CustomFieldDraft,
  type FieldRule,
} from "./pack-catalog";

export function CustomPackDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useI18n();
  const { pack, refreshVault } = useApp();
  const [rules, setRules] = useState<Record<string, FieldRule>>({});
  const [drafts, setDrafts] = useState<CustomFieldDraft[]>([]);
  const [dirty, setDirty] = useState(false);
  const [failure, setFailure] = useState<EngineFailure | null>(null);
  const [busy, startTransition] = useTransition();

  useEffect(() => {
    if (!open || !pack) return;
    setRules(rulesFromPack(pack));
    setDrafts(pack.customFields.map(draftFromField));
    setDirty(false);
    setFailure(null);
  }, [open, pack]);

  function save() {
    setFailure(null);
    startTransition(async () => {
      try {
        await call("pack.customize", {
          fields: rules,
          customFields: drafts.map(draftToField),
        });
        await refreshVault();
        setDirty(false);
        onOpenChange(false);
      } catch (err) {
        setFailure(failureOf(err));
      }
    });
  }

  return (
    <RecordDialog
      open={open}
      onOpenChange={onOpenChange}
      dirty={dirty}
      busy={busy}
    >
      <RecordDialogContent>
        <DialogHeader>
          <DialogTitle>{t("settings.pack.title")}</DialogTitle>
        </DialogHeader>
        <p className="text-muted-foreground text-xs">
          {t("settings.jurisdiction.customizeHint")}
        </p>
        <ErrorBanner failure={failure} />
        <Tabs defaultValue="builtin">
          <TabsList>
            <TabsTrigger value="builtin">
              {t("settings.pack.builtin")}
            </TabsTrigger>
            <TabsTrigger value="custom">
              {t("settings.pack.custom")}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="builtin" className="mt-3">
            <BuiltinFieldRules
              rules={rules}
              onChange={(next) => {
                setDirty(true);
                setRules(next);
              }}
            />
          </TabsContent>
          <TabsContent value="custom" className="mt-3">
            <CustomFieldsEditor
              drafts={drafts}
              onChange={(next) => {
                setDirty(true);
                setDrafts(next);
              }}
            />
          </TabsContent>
        </Tabs>
        <DialogFooter>
          <RecordDialogCancel />
          <Button type="button" disabled={busy} onClick={save}>
            {busy ? t("common.loading") : t("common.save")}
          </Button>
        </DialogFooter>
      </RecordDialogContent>
    </RecordDialog>
  );
}
