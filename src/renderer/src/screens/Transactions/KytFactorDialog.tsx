import { useEffect, useState, useTransition } from "react";
import { useI18n } from "@apollo/kit";
import {
  KYT_DECISIONS,
  KYT_SEVERITIES,
  type KytEntry,
} from "@apollo/engine/schema";
import type { KytView } from "@apollo/engine";
import type { EngineFailure } from "@apollo/engine/protocol";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  RecordDialog,
  RecordDialogCancel,
  RecordDialogContent,
} from "../../components/RecordDialog";
import { Input } from "../../components/controls";
import {
  EnumSelect,
  ErrorBanner,
  Field,
  failureOf,
  useLocale,
} from "../../components/bits";
import { call } from "../../lib/casp";

export type KytDialogMode =
  | { kind: "add" }
  | { kind: "override"; row: KytEntry }
  | { kind: "withdraw"; row: KytEntry };

/** Add a manual KYT factor, or override / withdraw an existing row. */
export function KytFactorDialog({
  txId,
  mode,
  onClose,
  onSaved,
}: {
  txId: string;
  mode: KytDialogMode | null;
  onClose: () => void;
  onSaved: (view: KytView) => void;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const [busy, startTransition] = useTransition();
  const [dirty, setDirty] = useState(false);
  const [failure, setFailure] = useState<EngineFailure | null>(null);
  const [factor, setFactor] = useState("");
  const [category, setCategory] = useState("");
  const [severity, setSeverity] =
    useState<(typeof KYT_SEVERITIES)[number]>("medium");
  const [decision, setDecision] = useState<(typeof KYT_DECISIONS)[number] | "">(
    "",
  );
  const [score, setScore] = useState("");
  const [note, setNote] = useState("");
  const row = mode && mode.kind !== "add" ? mode.row : null;

  useEffect(() => {
    if (!mode) return;
    setDirty(false);
    setFailure(null);
    setFactor(row?.factor ?? "");
    setCategory(row?.category ?? "manual");
    setSeverity(row?.severity ?? "medium");
    setDecision(row?.decision ?? "");
    setScore(row?.score != null ? String(row.score) : "");
    setNote("");
  }, [mode, row]);

  const touch =
    <T,>(fn: (v: T) => void) =>
    (v: T) => {
      setDirty(true);
      fn(v);
    };
  const withdraw = mode?.kind === "withdraw";
  const title =
    mode?.kind === "override"
      ? t("kyt.dialog.override")
      : withdraw
        ? t("kyt.dialog.withdraw")
        : t("kyt.dialog.add");

  return (
    <RecordDialog
      open={mode !== null}
      onOpenChange={(o) => !o && onClose()}
      dirty={dirty}
      busy={busy}
    >
      <RecordDialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              setFailure(null);
              try {
                const n = score.trim() === "" ? null : Number(score);
                const view = await call("kyt.record", {
                  txId,
                  factor: factor.trim(),
                  category: category.trim() || "manual",
                  severity,
                  decision: decision || null,
                  score: n !== null && Number.isFinite(n) ? n : null,
                  note,
                  supersedesId: row?.id ?? null,
                  removed: withdraw,
                });
                onSaved(view);
                onClose();
              } catch (err) {
                setFailure(failureOf(err));
              }
            });
          }}
        >
          <ErrorBanner failure={failure} />
          {row ? (
            <p className="text-muted-foreground text-xs">
              {t("kyt.dialog.keepsHistory")}
            </p>
          ) : null}
          {!withdraw ? (
            <>
              <Field label={t("kyt.factor")} htmlFor="kyt-factor">
                <Input
                  id="kyt-factor"
                  value={factor}
                  onChange={(e) => touch(setFactor)(e.target.value)}
                  className="h-8"
                  required
                  autoFocus
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t("kyt.severity")} htmlFor="kyt-severity">
                  <EnumSelect
                    id="kyt-severity"
                    value={severity}
                    values={KYT_SEVERITIES}
                    onChange={(v) => v && touch(setSeverity)(v)}
                    locale={locale}
                  />
                </Field>
                <Field label={t("kyt.decision")} htmlFor="kyt-decision">
                  <EnumSelect
                    id="kyt-decision"
                    value={decision}
                    values={KYT_DECISIONS}
                    allowEmpty
                    onChange={touch(setDecision)}
                    locale={locale}
                  />
                </Field>
                <Field label={t("kyt.category")} htmlFor="kyt-category">
                  <Input
                    id="kyt-category"
                    value={category}
                    onChange={(e) => touch(setCategory)(e.target.value)}
                    className="h-8"
                  />
                </Field>
                <Field label={t("kyt.score")} htmlFor="kyt-score">
                  <Input
                    id="kyt-score"
                    inputMode="decimal"
                    value={score}
                    onChange={(e) => touch(setScore)(e.target.value)}
                    className="num h-8"
                  />
                </Field>
              </div>
            </>
          ) : (
            <p className="text-sm font-medium">{row?.factor}</p>
          )}
          <Field
            label={row ? t("common.reason") : t("kyt.note")}
            htmlFor="kyt-note"
          >
            <Textarea
              id="kyt-note"
              value={note}
              onChange={(e) => touch(setNote)(e.target.value)}
              rows={2}
              required={Boolean(row)}
            />
          </Field>
          <DialogFooter>
            <RecordDialogCancel />
            <Button
              type="submit"
              disabled={busy}
              variant={withdraw ? "destructive" : "default"}
            >
              {busy ? t("common.loading") : title}
            </Button>
          </DialogFooter>
        </form>
      </RecordDialogContent>
    </RecordDialog>
  );
}
