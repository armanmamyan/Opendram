import { useEffect, useState } from "react";
import { useI18n } from "@apollo/kit";
import type { EngineFailure } from "@apollo/engine/protocol";
import { Button } from "@/components/ui/button";
import { ErrorBanner, failureOf } from "../../components/bits";
import { Checkbox, SelectField, SelectOption } from "../../components/controls";
import { CustomPackDialog } from "../../components/pack";
import { packLabel } from "../../i18n";
import { call, isElectron } from "../../lib/casp";
import { useApp, useOp } from "../../lib/store";

/** Pack fields a desk may show, hide or require, with their form labels. */
const PACK_FIELDS = [
  ["subject.taxId", "subjects.form.taxId"],
  ["subject.patronymic", "subjects.form.patronymic"],
  ["subject.residency", "subjects.form.residency"],
  ["tx.settlement", "tx.form.settlement"],
  ["tx.venue", "tx.form.venue"],
  ["tx.serviceType", "tx.form.serviceType"],
  ["tx.notionalQuote", "tx.form.notional"],
] as const;

type FieldRule = { visible: boolean; required: boolean };

/** Settings → Jurisdiction: the active pack and its field rules. */
export function JurisdictionPage() {
  const { t, locale } = useI18n();
  const { vault, pack, workspace, refreshVault } = useApp();
  const { data: packs } = useOp(() => call("pack.list"), []);
  const [failure, setFailure] = useState<EngineFailure | null>(null);
  const [switching, setSwitching] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [fieldEdits, setFieldEdits] = useState<Record<
    string,
    FieldRule
  > | null>(null);

  useEffect(() => setFieldEdits(null), [pack?.id]);

  if (!vault || !pack) return null;
  const packId = pack.id;
  const rules: Record<string, FieldRule> =
    fieldEdits ??
    Object.fromEntries(
      PACK_FIELDS.map(([key]) => [
        key,
        {
          visible: pack.fields[key]?.visible ?? true,
          required: pack.fields[key]?.required ?? false,
        },
      ]),
    );

  async function switchPack(id: string) {
    if (!id || id === packId) return;
    setSwitching(true);
    setFailure(null);
    try {
      await call("pack.set", { id });
      await refreshVault();
      if (id === "CUSTOM") setCustomizeOpen(true);
    } catch (err) {
      setFailure(failureOf(err));
    } finally {
      setSwitching(false);
    }
  }
  async function saveFields() {
    if (!fieldEdits) return;
    setFailure(null);
    try {
      await call("pack.override", { fields: fieldEdits });
      setFieldEdits(null);
      await refreshVault();
    } catch (err) {
      setFailure(failureOf(err));
    }
  }

  return (
    <>
      <section id="jurisdiction" className="space-y-4 text-sm">
        <ErrorBanner failure={failure} />
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">
            {packLabel(pack.id, locale)} · v{pack.version}
          </span>
          <span className="flex-1" />
          <SelectField
            value={pack.id}
            disabled={switching}
            onValueChange={(value) => void switchPack(value)}
            className="border-input bg-background h-8 rounded-md border px-2 text-sm"
            aria-label={t("settings.jurisdiction.switch")}
          >
            {(packs ?? [{ id: pack.id }]).map((p) => (
              <SelectOption key={p.id} value={p.id}>
                {packLabel(p.id, locale)}
              </SelectOption>
            ))}
          </SelectField>
          {pack.id === "CUSTOM" ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setCustomizeOpen(true)}
            >
              {t("settings.jurisdiction.customize")}
            </Button>
          ) : isElectron && !workspace ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                void call("host.reveal", {
                  path: `${vault.path}/config/pack.yaml`,
                })
              }
            >
              {t("settings.jurisdiction.revealPack")}
            </Button>
          ) : null}
        </div>
        {pack.id === "CUSTOM" ? (
          <p className="text-muted-foreground">
            {t("settings.jurisdiction.customizeHint")}
          </p>
        ) : (
          <div>
            <p className="mb-1 text-xs font-medium">
              {t("settings.jurisdiction.fields")}
            </p>
            <ul className="divide-border divide-y">
              {PACK_FIELDS.map(([key, label]) => {
                const current = rules[key]!;
                const set = (patch: Partial<FieldRule>) =>
                  setFieldEdits({ ...rules, [key]: { ...current, ...patch } });
                return (
                  <li key={key} className="flex items-center gap-4 py-2">
                    <span className="flex-1">{t(label)}</span>
                    <label className="flex items-center gap-1.5 text-xs">
                      <Checkbox
                        checked={current.visible}
                        onCheckedChange={(v) => set({ visible: v === true })}
                      />
                      {t("settings.jurisdiction.show")}
                    </label>
                    <label className="flex items-center gap-1.5 text-xs">
                      <Checkbox
                        checked={current.required}
                        onCheckedChange={(v) => set({ required: v === true })}
                      />
                      {t("settings.jurisdiction.required")}
                    </label>
                  </li>
                );
              })}
            </ul>
            {fieldEdits ? (
              <div className="mt-3 flex justify-end gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setFieldEdits(null)}
                >
                  {t("common.cancel")}
                </Button>
                <Button size="sm" onClick={() => void saveFields()}>
                  {t("common.save")}
                </Button>
              </div>
            ) : null}
          </div>
        )}
        <div className="text-muted-foreground text-xs">
          {t("settings.jurisdiction.exports")}:{" "}
          {(pack.exports?.xlsx?.subjects ?? []).join(", ") || "—"}
        </div>
      </section>
      {pack.id === "CUSTOM" ? (
        <CustomPackDialog
          open={customizeOpen}
          onOpenChange={setCustomizeOpen}
        />
      ) : null}
    </>
  );
}
