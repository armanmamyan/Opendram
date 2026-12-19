import { useEffect, useRef, useState, useTransition } from "react";
import { useI18n } from "@apollo/kit";
import { FILE_KINDS, type FileKind } from "@apollo/engine/schema";
import type { DossierResult, DossierSection } from "@apollo/engine";
import type { EngineFailure } from "@apollo/engine/protocol";
import { Button } from "@/components/ui/button";
import {
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FolderOpen, Paperclip } from "lucide-react";
import {
  RecordDialog,
  RecordDialogCancel,
  RecordDialogContent,
} from "../RecordDialog";
import { Checkbox, Input, SelectField, SelectOption } from "../controls";
import { EnumSelect, ErrorBanner, Field, failureOf, useLocale } from "../bits";
import { call, isElectron } from "../../lib/casp";
import { useOp } from "../../lib/store";
import { fmtDateTime } from "../../lib/format";
import { enumLabel } from "../../i18n";

const SECTIONS: DossierSection[] = [
  "profile",
  "kyc",
  "risk",
  "wallets",
  "transactions",
  "kyt",
  "documents",
];
const EMBEDDABLE = /\.(jpe?g|png|pdf)$/i;

/** Build one user's PDF: pick sections, pick or add documents, then export. */
export function DossierDialog({
  open,
  onOpenChange,
  subjectId: presetSubject,
  txIds: presetTx,
  readOnly,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subjectId?: string;
  txIds?: string[];
  /** Sample (seed) users cannot take new files. */
  readOnly?: boolean;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const [subjectId, setSubjectId] = useState(presetSubject ?? "");
  const [title, setTitle] = useState("");
  const [sections, setSections] = useState<Set<DossierSection>>(
    new Set(SECTIONS),
  );
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [txMode, setTxMode] = useState<"all" | "picked">(
    presetTx?.length ? "picked" : "all",
  );
  const [txPicked, setTxPicked] = useState<Set<string>>(
    new Set(presetTx ?? []),
  );
  const [addKind, setAddKind] = useState<FileKind>("id_front");
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [failure, setFailure] = useState<EngineFailure | null>(null);
  const [result, setResult] = useState<DossierResult | null>(null);
  const [busy, startTransition] = useTransition();

  const { data: subjects } = useOp(
    async () =>
      presetSubject ? null : call("subject.list", { status: "all" }),
    [presetSubject],
  );
  const { data: files, reload: reloadFiles } = useOp(
    async () => (subjectId ? call("subject.files.list", { subjectId }) : []),
    [subjectId],
  );
  const { data: txs } = useOp(
    async () =>
      subjectId ? call("tx.list", { subjectId, status: "all" }) : [],
    [subjectId],
  );
  const subject = subjects?.find((s) => s.id === subjectId);
  const seed = readOnly ?? Boolean(subject?.seed);

  useEffect(() => {
    if (!open) return;
    setResult(null);
    setFailure(null);
    if (presetSubject) setSubjectId(presetSubject);
  }, [open, presetSubject]);

  // Files are included by default; unticking one sticks across uploads.
  const seen = useRef(new Set<string>());
  useEffect(() => {
    const fresh = (files ?? []).filter((f) => !seen.current.has(f.id));
    if (fresh.length === 0) return;
    for (const f of fresh) seen.current.add(f.id);
    setPicked((prev) => new Set([...prev, ...fresh.map((f) => f.id)]));
  }, [files]);

  async function attach(paths: string[]) {
    if (!subjectId || paths.length === 0) return;
    setUploading(true);
    setFailure(null);
    try {
      for (const path of paths)
        await call("subject.attachFile", { subjectId, path, kind: addKind });
      reloadFiles();
    } catch (err) {
      setFailure(failureOf(err));
    } finally {
      setUploading(false);
    }
  }

  const toggle = <T,>(set: Set<T>, v: T, on: boolean) => {
    const next = new Set(set);
    if (on) next.add(v);
    else next.delete(v);
    return next;
  };

  return (
    <RecordDialog
      open={open}
      onOpenChange={onOpenChange}
      dirty={false}
      busy={busy || uploading}
    >
      <RecordDialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("dossier.title")}</DialogTitle>
        </DialogHeader>
        <p className="text-muted-foreground -mt-2 text-xs">
          {t("dossier.hint")}
        </p>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              setFailure(null);
              setResult(null);
              try {
                const r = await call("export.dossierPdf", {
                  subjectId,
                  title: title.trim() || undefined,
                  sections: SECTIONS.filter((s) => sections.has(s)),
                  fileIds: (files ?? [])
                    .filter((f) => picked.has(f.id))
                    .map((f) => f.id),
                  txIds: txMode === "picked" ? [...txPicked] : undefined,
                });
                setResult(r);
              } catch (err) {
                setFailure(failureOf(err));
              }
            });
          }}
        >
          <ErrorBanner failure={failure} />
          <div className="max-h-[58vh] space-y-4 overflow-y-auto pr-1">
            <div className="grid grid-cols-2 gap-3">
              {!presetSubject ? (
                <Field label={t("dossier.user")} htmlFor="ds-user">
                  <SelectField
                    id="ds-user"
                    value={subjectId}
                    onValueChange={setSubjectId}
                    className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
                  >
                    <SelectOption value="">
                      {t("dossier.pickUser")}
                    </SelectOption>
                    {(subjects ?? []).map((s) => (
                      <SelectOption key={s.id} value={s.id}>
                        #{s.localNo} · {s.displayName}
                      </SelectOption>
                    ))}
                  </SelectField>
                </Field>
              ) : null}
              <Field
                label={t("dossier.docTitle")}
                htmlFor="ds-title"
                className={presetSubject ? "col-span-2" : undefined}
              >
                <Input
                  id="ds-title"
                  value={title}
                  placeholder={t("dossier.docTitlePlaceholder")}
                  onChange={(e) => setTitle(e.target.value)}
                  className="h-8"
                />
              </Field>
            </div>

            <fieldset>
              <legend className="mb-1.5 text-xs font-medium">
                {t("dossier.sections")}
              </legend>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {SECTIONS.map((s) => (
                  <label key={s} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={sections.has(s)}
                      onCheckedChange={(v) =>
                        setSections((x) => toggle(x, s, v === true))
                      }
                    />
                    {t(`dossier.section.${s}`)}
                  </label>
                ))}
              </div>
            </fieldset>

            {sections.has("transactions") || sections.has("kyt") ? (
              <fieldset className="space-y-1.5">
                <legend className="mb-1 text-xs font-medium">
                  {t("dossier.txScope")}
                </legend>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="ds-tx"
                    checked={txMode === "all"}
                    onChange={() => setTxMode("all")}
                  />
                  {t("dossier.txAll", { count: txs?.length ?? 0 })}
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="ds-tx"
                    checked={txMode === "picked"}
                    onChange={() => setTxMode("picked")}
                  />
                  {t("dossier.txPicked", { count: txPicked.size })}
                </label>
                {txMode === "picked" ? (
                  <ul className="border-border ml-5 max-h-36 space-y-1 overflow-y-auto rounded-md border p-2">
                    {(txs ?? []).map((x) => (
                      <li key={x.id}>
                        <label className="flex items-center gap-2 text-xs">
                          <Checkbox
                            checked={txPicked.has(x.id)}
                            onCheckedChange={(v) =>
                              setTxPicked((s) => toggle(s, x.id, v === true))
                            }
                          />
                          <span className="num">#{x.localNo}</span>
                          <span>
                            {enumLabel(x.direction, locale)} {x.qty} {x.asset}
                          </span>
                          <span className="text-muted-foreground ml-auto">
                            {fmtDateTime(x.bookedAt, locale)}
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </fieldset>
            ) : null}

            <fieldset className="space-y-2">
              <legend className="text-xs font-medium">
                {t("dossier.files")}
              </legend>
              <p className="text-muted-foreground text-xs">
                {t("dossier.filesHint")}
              </p>
              {files && files.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  {t("dossier.noFiles")}
                </p>
              ) : (
                <ul className="border-border divide-border divide-y rounded-md border">
                  {(files ?? []).map((f) => (
                    <li
                      key={f.id}
                      className="flex items-center gap-2 px-3 py-1.5 text-sm"
                    >
                      <Checkbox
                        checked={picked.has(f.id)}
                        onCheckedChange={(v) =>
                          setPicked((s) => toggle(s, f.id, v === true))
                        }
                        aria-label={f.name}
                      />
                      <span className="min-w-0 flex-1 truncate">{f.name}</span>
                      <span className="text-muted-foreground text-xs">
                        {enumLabel(f.kind, locale)}
                      </span>
                      {!EMBEDDABLE.test(f.name) ? (
                        <span className="text-muted-foreground text-xs italic">
                          {t("dossier.notEmbeddable")}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
              {subjectId && !seed ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    const paths = Array.from(e.dataTransfer.files)
                      .map((f) => {
                        try {
                          return window.casp?.pathForFile(f) ?? null;
                        } catch {
                          return null;
                        }
                      })
                      .filter((p): p is string => Boolean(p));
                    void attach(paths);
                  }}
                  className={`border-border flex flex-wrap items-center gap-3 rounded-md border border-dashed px-3 py-2.5 text-sm transition-colors ${dragOver ? "bg-accent/50" : ""}`}
                >
                  <Paperclip
                    className="text-muted-foreground size-4"
                    aria-hidden
                  />
                  <span className="text-muted-foreground">
                    {t("dossier.drop")}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={uploading || !isElectron}
                    onClick={() =>
                      void call("host.pickFiles", {
                        multiple: true,
                        title: t("dialog.attach"),
                      }).then((r) => attach(r.paths))
                    }
                  >
                    <FolderOpen aria-hidden />
                    {uploading ? t("dossier.uploading") : t("dossier.add")}
                  </Button>
                  <span className="ml-auto flex items-center gap-2 text-xs">
                    <span className="text-muted-foreground">
                      {t("dossier.addAs")}
                    </span>
                    <span className="w-36">
                      <EnumSelect
                        value={addKind}
                        values={FILE_KINDS}
                        onChange={(v) => v && setAddKind(v)}
                        locale={locale}
                      />
                    </span>
                  </span>
                </div>
              ) : null}
            </fieldset>
          </div>

          {result ? (
            <div
              className="border-border flex flex-col items-start gap-2 bg-muted/30 rounded-md border px-3 py-2 text-sm"
              role="status"
            >
              <p className="font-medium">{t("export.saved")}</p>
              <p className="text-muted-foreground mono break-all text-xs">
                {result.path}
              </p>
              <p className="text-muted-foreground mt-1 text-xs">
                {t("dossier.done", {
                  pages: result.pages,
                  images: result.images,
                  pdfs: result.appendedPdfs,
                })}
              </p>
              {result.skipped.length > 0 ? (
                <p className="text-muted-foreground text-xs">
                  {t("dossier.skipped", {
                    names: result.skipped.map((s) => s.name).join(", "),
                  })}
                </p>
              ) : null}
              {isElectron ? (
                <div className="mt-2 flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void call("host.openPath", { path: result.path })
                    }
                  >
                    {t("export.open")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      void call("host.reveal", { path: result.path })
                    }
                  >
                    {t("export.reveal")}
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}

          <DialogFooter>
            <RecordDialogCancel />
            <Button
              type="submit"
              disabled={busy || uploading || !subjectId || sections.size === 0}
            >
              {busy ? t("dossier.building") : t("dossier.build")}
            </Button>
          </DialogFooter>
        </form>
      </RecordDialogContent>
    </RecordDialog>
  );
}
