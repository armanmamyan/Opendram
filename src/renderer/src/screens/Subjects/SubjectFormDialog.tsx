import { toast } from "sonner";
import {
  RecordDialog,
  RecordDialogContent,
  RecordDialogCancel,
} from "../../components/RecordDialog";
import {
  Checkbox,
  Input,
  SelectField,
  SelectOption,
} from "../../components/controls";
import { useEffect, useState, useTransition } from "react";
import { useI18n } from "@apollo/kit";
import { PageHeader } from "../../components/PageHeader";
import {
  DOC_TYPES,
  KYC_LEVELS,
  packFieldRequired,
  RISK_LEVELS,
  SUBJECT_KINDS,
  SUBJECT_STATUSES,
  type KycMethod,
  type Subject,
} from "@apollo/engine/schema";
import type { SubjectListItem } from "@apollo/engine";
import type { EngineFailure } from "@apollo/engine/protocol";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FileText, Link2, Paperclip, Plus, Trash2, Users } from "lucide-react";
import { call, failureMessage, isElectron } from "../../lib/casp";
import {
  applyCustomExtras,
  CustomFieldInput,
  customFieldRequired,
  packWarningText,
  shownCustomFields,
} from "../../components/pack";
import { useOp, useApp } from "../../lib/store";
import { useRouter, useNavigationGuard } from "../../lib/router";
import {
  Address,
  ConfirmDialog,
  DataTable,
  EmptyState,
  EnumSelect,
  ErrorBanner,
  Field,
  LocalNo,
  Money,
  OtherFields,
  Pill,
  SectionTitle,
  failureOf,
  otherFields,
  useLocale,
  type Column,
} from "../../components/bits";
import { AttachModal, type AttachMode } from "../../components/AttachModal";
import { fmtDate, fmtDateTime } from "../../lib/format";
import { enumLabel } from "../../i18n";
import {
  NewUserKycSection,
  effectiveDefault,
  manualDefaults,
  manualNeedsReason,
  manualPayload,
  sumsubActive,
  useKycConfig,
  type ManualKycValue,
} from "../../components/kyc";
import type { NewUserKycResult } from "./new-user-kyc";

type SubjectFormState = Partial<
  Pick<
    Subject,
    | "kind"
    | "status"
    | "risk"
    | "residency"
    | "kycLevel"
    | "displayName"
    | "legalName"
    | "firstName"
    | "lastName"
    | "patronymic"
    | "dob"
    | "nationality"
    | "docType"
    | "docNumber"
    | "docCountry"
    | "docExpires"
    | "email"
    | "phone"
    | "address"
    | "taxId"
    | "registrationNumber"
    | "expiresAt"
  >
>;

export function SubjectFormDialog({
  open,
  onOpenChange,
  existing,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  existing?: Subject;
  onSaved: (s: Subject, kyc?: NewUserKycResult) => void;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const { pack } = useApp();
  const [another, setAnother] = useState(false);
  const [resetCount, setResetCount] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [busy, startTransition] = useTransition();
  const [f, setF] = useState<SubjectFormState & { rev?: number }>({});
  const [extras, setExtras] = useState<Record<string, unknown>>({});
  const [storedExtras, setStoredExtras] = useState<Record<string, unknown>>({});
  const [failure, setFailure] = useState<EngineFailure | null>(null);
  const { data: kycConfig } = useKycConfig();
  const [method, setMethod] = useState<KycMethod>("manual");
  const [manual, setManual] = useState<ManualKycValue>(() =>
    manualDefaults({}),
  );
  const [manualTouched, setManualTouched] = useState(false);
  const [showKycErrors, setShowKycErrors] = useState(false);
  const defaultMethod = effectiveDefault(kycConfig);
  const canSumsub = sumsubActive(kycConfig);
  const visible = (key: string): boolean => pack?.fields[key]?.visible ?? true;
  const kind = f.kind ?? "natural_person";
  const required = (key: string): boolean =>
    pack ? packFieldRequired(pack, key, kind) : false;
  useEffect(() => {
    if (!open) {
      setDirty(false);
      return;
    }
    if (!dirty) {
      setFailure(null);
      setShowKycErrors(false);
      setManualTouched(false);
      setManual(manualDefaults({}));
      const fallbackCountry =
        typeof pack?.defaults?.["subject.residency"] === "string" &&
        pack?.defaults?.["subject.residency"]
          ? (pack.defaults["subject.residency"] as string)
          : "unknown";
      setF(
        existing
          ? { ...existing }
          : {
              kind: "natural_person",
              status: "active",
              risk: "medium",
              residency: fallbackCountry,
              nationality:
                typeof pack?.defaults?.["subject.nationality"] === "string" &&
                pack?.defaults?.["subject.nationality"]
                  ? (pack.defaults["subject.nationality"] as string)
                  : fallbackCountry,
              docCountry:
                typeof pack?.defaults?.["subject.docCountry"] === "string" &&
                pack?.defaults?.["subject.docCountry"]
                  ? (pack.defaults["subject.docCountry"] as string)
                  : fallbackCountry,
              docType: "passport",
              kycLevel: "standard",
            },
      );
      const rawExtras =
        (existing as unknown as { extras?: Record<string, unknown> })?.extras ??
        {};
      setStoredExtras(rawExtras);
      setExtras(rawExtras);
    }
  }, [open, dirty, existing, pack, resetCount]);
  useEffect(() => {
    if (open && !dirty) setMethod(defaultMethod);
  }, [open, dirty, defaultMethod, resetCount]);
  // Until the operator edits the manual block, keep its defaults in step with identity.
  useEffect(() => {
    if (!manualTouched)
      setManual((m) => ({
        ...manualDefaults(f),
        kycStatus: m.kycStatus,
        amlStatus: m.amlStatus,
      }));
  }, [f, manualTouched]);
  const set = <K extends keyof SubjectFormState>(
    k: K,
    v: SubjectFormState[K],
  ) => {
    setDirty(true);
    setF((s) => ({ ...s, [k]: v }));
  };
  const errFor = (field: string) =>
    failure?.field === field ? failureMessage(failure, locale) : null;
  const person = f.kind !== "legal_entity";
  const subjectCustomFields = shownCustomFields(pack?.customFields, "subject", {
    kind,
    stored: storedExtras,
  });

  async function submit(kycMethod: KycMethod = method) {
    setFailure(null);
    if (!existing && kycMethod === "manual" && manualNeedsReason(manual)) {
      setShowKycErrors(true);
      return;
    }
    try {
      const payload: Record<string, unknown> = { ...f, id: existing?.id };
      for (const k of ["dob", "docExpires", "expiresAt"] as const)
        if (payload[k] === "") payload[k] = null;
      const mergedExtras = applyCustomExtras(
        storedExtras,
        extras,
        subjectCustomFields,
      );
      if (Object.keys(mergedExtras).length > 0) payload.extras = mergedExtras;
      else if (existing) payload.extras = {};
      const rec = await call("subject.upsert", {
        subject: payload,
        expectedRevision: f.rev,
      });
      const warned = packWarningText(rec.packWarnings, pack, locale, t);
      if (warned) toast.warning(warned);
      // KYC follows the saved user (spec §3.4–3.6). The user is kept even if
      // this half fails; the user page then offers Retry Sumsub or Manual.
      let kyc: NewUserKycResult | undefined;
      if (!existing) {
        kyc = { method: kycMethod };
        if (kycMethod === "manual") {
          try {
            const a = await call(
              "applicant.manual",
              manualPayload(rec.meta.id, manual, rec.meta),
            );
            kyc.manualStatus = a.kycStatus;
          } catch (err) {
            kyc.error = failureOf(err)?.code ?? "INTERNAL";
          }
        } else if (kycMethod === "sumsub") {
          const out = await call("kyc.sumsub.start", {
            subjectId: rec.meta.id,
          });
          kyc.outcome = out;
        }
      }
      if (another && !existing && kycMethod !== "sumsub" && !kyc?.error) {
        toast.success(t("desktop.created", { name: rec.meta.displayName }));
        setDirty(false);
        setResetCount((n) => n + 1);
        requestAnimationFrame(() =>
          document.getElementById("sf-displayName")?.focus(),
        );
      } else {
        onOpenChange(false);
        onSaved(rec.meta, kyc);
      }
    } catch (err) {
      setFailure(failureOf(err));
    }
  }

  const txt = (
    k: keyof SubjectFormState,
    label: string,
    opts: {
      type?: string;
      mono?: boolean;
      required?: boolean;
      hint?: string;
    } = {},
  ) => (
    <Field label={label} htmlFor={`sf-${k}`} error={errFor(k)} hint={opts.hint}>
      <Input
        id={`sf-${k}`}
        type={opts.type ?? "text"}
        value={(f[k] as string | null | undefined) ?? ""}
        onChange={(e) => set(k, e.target.value as never)}
        className={`h-8 ${opts.mono ? "mono" : ""}`}
        required={opts.required}
        aria-invalid={Boolean(errFor(k))}
      />
    </Field>
  );

  return (
    <RecordDialog
      open={open}
      onOpenChange={onOpenChange}
      dirty={dirty}
      busy={busy}
    >
      <RecordDialogContent className="max-h-[90vh] max-w-2xl overflow-auto">
        <DialogHeader>
          <DialogTitle>
            {existing ? existing.displayName : t("subjects.new")}
          </DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(() => submit());
          }}
          // The browser cannot focus an empty required field inside a closed
          // section and would refuse the save without saying why.
          onInvalidCapture={(e) => {
            const section = (e.target as HTMLElement).closest("details");
            if (section) section.open = true;
          }}
        >
          {dirty && existing && existing.rev !== f.rev ? (
            <ErrorBanner message={t("workspace.recordConflict")} />
          ) : (
            <ErrorBanner failure={failure} />
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field
              label={existing ? t("subjects.form.kind") : t("kyc.new.type")}
              className="col-span-2"
            >
              <div
                className="theme-options ml-2"
                role="radiogroup"
                aria-label={t("subjects.form.kind")}
                data-tour="new-user-type"
              >
                {SUBJECT_KINDS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={(f.kind ?? "natural_person") === k}
                    aria-pressed={(f.kind ?? "natural_person") === k}
                    onClick={() => set("kind", k)}
                  >
                    {enumLabel(k, locale)}
                  </button>
                ))}
              </div>
            </Field>
            {txt("displayName", t("subjects.form.displayName"), {
              required: true,
            })}
            {person ? (
              <>
                {txt("firstName", t("subjects.form.firstName"), {
                  required: required("subject.firstName"),
                })}
                {txt("lastName", t("subjects.form.lastName"), {
                  required: required("subject.lastName"),
                })}
                {visible("subject.patronymic")
                  ? txt("patronymic", t("subjects.form.patronymic"), {
                      required: required("subject.patronymic"),
                      hint: t("subjects.form.patronymicHint"),
                    })
                  : null}
                {visible("subject.dob")
                  ? txt("dob", t("subjects.form.dob"), {
                      type: "date",
                      required: required("subject.dob"),
                    })
                  : null}
              </>
            ) : (
              <>
                {visible("subject.legalName")
                  ? txt("legalName", t("subjects.form.legalName"), {
                      required: required("subject.legalName"),
                    })
                  : null}
                {visible("subject.registrationNumber")
                  ? txt(
                      "registrationNumber",
                      t("subjects.form.registrationNumber"),
                      {
                        mono: true,
                        required: required("subject.registrationNumber"),
                      },
                    )
                  : null}
              </>
            )}
          </div>
          <details className="form-section" open={failure ? true : undefined}>
            <summary>{t("desktop.identityDetails")}</summary>
            <div>
              {visible("subject.nationality")
                ? txt("nationality", t("subjects.form.nationality"), {
                    mono: true,
                    required: required("subject.nationality"),
                  })
                : null}
              {visible("subject.residency")
                ? txt("residency", t("subjects.form.residency"), {
                    mono: true,
                    required: required("subject.residency"),
                  })
                : null}
              {visible("subject.docType") ? (
                <Field label={t("subjects.form.docType")} htmlFor="sf-docType">
                  <EnumSelect
                    id="sf-docType"
                    value={f.docType ?? "passport"}
                    values={DOC_TYPES}
                    onChange={(v) => v && set("docType", v)}
                    locale={locale}
                  />
                </Field>
              ) : null}
              {visible("subject.docNumber")
                ? txt("docNumber", t("subjects.form.docNumber"), {
                    mono: true,
                    required: required("subject.docNumber"),
                  })
                : null}
              {visible("subject.docCountry")
                ? txt("docCountry", t("subjects.form.docCountry"), {
                    mono: true,
                    required: required("subject.docCountry"),
                  })
                : null}
              {visible("subject.docExpires")
                ? txt("docExpires", t("subjects.form.docExpires"), {
                    type: "date",
                    required: required("subject.docExpires"),
                  })
                : null}
              {visible("subject.email")
                ? txt("email", t("subjects.form.email"), {
                    type: "email",
                    required: required("subject.email"),
                  })
                : null}
              {visible("subject.phone")
                ? txt("phone", t("subjects.form.phone"), {
                    required: required("subject.phone"),
                  })
                : null}
              {visible("subject.address") ? (
                <div className="col-span-2">
                  {txt("address", t("subjects.form.address"), {
                    required: required("subject.address"),
                  })}
                </div>
              ) : null}
              {visible("subject.taxId")
                ? txt("taxId", t("subjects.form.taxId"), {
                    mono: true,
                    required: required("subject.taxId"),
                  })
                : null}
              {subjectCustomFields.map((cf) => (
                <CustomFieldInput
                  key={cf.key}
                  id={`sf-extras-${cf.key}`}
                  field={cf}
                  value={extras[cf.key]}
                  required={customFieldRequired(cf, kind)}
                  error={errFor(`extras.${cf.key}`)}
                  onChange={(value) => {
                    setDirty(true);
                    setExtras({ ...extras, [cf.key]: value });
                  }}
                />
              ))}
            </div>
          </details>
          <details className="form-section" open={failure ? true : undefined}>
            <summary>{t("desktop.complianceDetails")}</summary>
            <div>
              <Field label={t("subjects.form.risk")} htmlFor="sf-risk">
                <EnumSelect
                  id="sf-risk"
                  value={f.risk ?? "medium"}
                  values={RISK_LEVELS}
                  onChange={(v) => v && set("risk", v)}
                  locale={locale}
                />
              </Field>
              <Field label={t("subjects.form.kycLevel")} htmlFor="sf-kycLevel">
                <EnumSelect
                  id="sf-kycLevel"
                  value={f.kycLevel ?? "standard"}
                  values={KYC_LEVELS}
                  onChange={(v) => v && set("kycLevel", v)}
                  locale={locale}
                />
              </Field>
              <Field label={t("subjects.form.status")} htmlFor="sf-status">
                <EnumSelect
                  id="sf-status"
                  value={f.status ?? "active"}
                  values={SUBJECT_STATUSES}
                  onChange={(v) => v && set("status", v)}
                  locale={locale}
                />
              </Field>
              {txt("expiresAt", t("subjects.form.expiresAt"), { type: "date" })}
            </div>
          </details>
          {!existing ? (
            <NewUserKycSection
              method={method}
              config={kycConfig}
              manual={manual}
              onManualChange={(v) => {
                setDirty(true);
                setManualTouched(true);
                setManual(v);
              }}
              email={f.email ?? undefined}
              phone={f.phone ?? undefined}
              showErrors={showKycErrors}
            />
          ) : null}
          {!existing && method !== "sumsub" && (
            <label className="flex items-center gap-2 text-xs">
              <Checkbox
                checked={another}
                onCheckedChange={(value) => setAnother(value === true)}
              />
              {t("desktop.createAnother")}
            </label>
          )}
          <DialogFooter className="flex-wrap gap-2 sm:justify-between">
            {!existing ? (
              <div
                className="flex flex-wrap items-center gap-1"
                data-tour="new-user-footer"
              >
                {method !== "skip" ? (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    disabled={busy}
                    onClick={() => startTransition(() => submit("skip"))}
                  >
                    {t("kyc.new.withoutKyc")}
                  </Button>
                ) : null}
                {method !== "manual" ? (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    onClick={() => setMethod("manual")}
                  >
                    {t("kyc.new.useManual")}
                  </Button>
                ) : canSumsub && defaultMethod === "sumsub" ? (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    onClick={() => setMethod("sumsub")}
                  >
                    {t("kyc.new.useSumsub")}
                  </Button>
                ) : null}
              </div>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <RecordDialogCancel />
              <Button type="submit" disabled={busy}>
                {busy
                  ? t("common.loading")
                  : existing
                    ? t("common.save")
                    : method === "sumsub"
                      ? t("kyc.new.createLink")
                      : method === "manual"
                        ? t("kyc.new.createManual")
                        : t("kyc.new.createOnly")}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </RecordDialogContent>
    </RecordDialog>
  );
}
