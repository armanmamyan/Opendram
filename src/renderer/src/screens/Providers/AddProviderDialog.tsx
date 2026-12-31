import { useId, useState } from "react";
import type { EngineFailure } from "@apollo/engine/protocol";
import { useI18n } from "@apollo/kit";
import { Info } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AI_INSTANCE_ID,
  aiDriver,
  newProvider,
  nextInstanceId,
  ownHome,
  type AiDriverId,
  type AiProvider,
  type AiProviderConfig,
} from "../../../../shared/ai";
import { ProviderIcon, aiErrorText, wasDeclined } from "../../components/ai";
import { ErrorBanner, failureOf } from "../../components/bits";
import { Input } from "../../components/controls";
import { call } from "../../lib/casp";
import { AccentPicker } from "./AccentPicker";
import { DriverGrid } from "./DriverGrid";
import { StepRail } from "./StepRail";
import { runtimeFields } from "./runtime-fields";

/**
 * Add provider in three steps. Most people only need the first: pick a tool
 * and sign in. The other two name the instance and point it at its files.
 */
export function AddProviderDialog({
  providers,
  onList,
  onAdded,
  onClose,
}: {
  providers: AiProvider[];
  onList: (list: AiProvider[]) => void;
  onAdded: (id: string) => void;
  onClose: () => void;
}) {
  const { t, locale } = useI18n();
  const fieldId = useId();
  const taken = providers.map((p) => p.id);
  const fresh = (driver: AiDriverId): AiProviderConfig => {
    const id = nextInstanceId(driver, taken);
    const n = /_(\d+)$/.exec(id)?.[1];
    const { label } = aiDriver(driver);
    return {
      ...newProvider(driver, id, n ? `${label} ${n}` : label),
      ...(providers.some((p) => p.driver === driver) && ownHome(driver, id)),
    };
  };
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState(() => fresh("codex"));
  const [failure, setFailure] = useState<EngineFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const info = aiDriver(draft.driver);
  const patch = (change: Partial<AiProviderConfig>) =>
    setDraft((d) => ({ ...d, ...change }));
  /** A suggested folder is named after the ID, so it follows a new one. */
  const rename = (id: string) =>
    setDraft((d) => {
      const own = ownHome(d.driver, d.id);
      const suggested =
        (d.homePath || d.shadowHomePath) &&
        d.homePath === own.homePath &&
        d.shadowHomePath === own.shadowHomePath;
      return { ...d, id, ...(suggested && ownHome(d.driver, id)) };
    });
  const idProblem = !AI_INSTANCE_ID.test(draft.id)
    ? "ai.error.BAD_INSTANCE_ID"
    : taken.some((id) => id.toLowerCase() === draft.id.toLowerCase())
      ? "ai.error.INSTANCE_ID_TAKEN"
      : null;

  async function add(signIn: boolean) {
    setBusy(true);
    setFailure(null);
    try {
      onList(
        await call("ai.providers.save", { provider: draft, create: true }),
      );
    } catch (err) {
      setBusy(false);
      if (!wasDeclined(err)) {
        setFailure(failureOf(err) ?? null);
        if (!failureOf(err)) toast.error(aiErrorText(err, locale));
      }
      return;
    }
    onAdded(draft.id);
    onClose();
    if (!signIn) return;
    try {
      onList(await call("ai.auth.start", { id: draft.id }));
    } catch (err) {
      // The new provider's own page explains how to install it.
      toast.error(aiErrorText(err, locale));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("ai.add.title")}</DialogTitle>
          <DialogDescription>{t("ai.add.hint")}</DialogDescription>
        </DialogHeader>
        <StepRail
          current={step}
          steps={[
            t("ai.add.step.provider"),
            t("ai.add.step.identity"),
            t("ai.add.step.config"),
          ]}
        />
        <ErrorBanner failure={failure} />
        {step === 0 ? (
          <>
            <DriverGrid
              label={t("ai.add.step.provider")}
              value={draft.driver}
              onChange={(driver) => setDraft(fresh(driver))}
            />
            {providers.some((p) => p.driver === draft.driver) ? (
              <p className="text-muted-foreground bg-muted/50 flex gap-2 rounded-md border p-3 text-sm">
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                {t(info.home ? "ai.add.several" : "ai.add.severalShared", {
                  name: info.label,
                })}
              </p>
            ) : null}
            <DialogFooter>
              <Button variant="ghost" className="sm:mr-auto" onClick={onClose}>
                {t("common.cancel")}
              </Button>
              <Button variant="outline" onClick={() => setStep(1)}>
                {t("ai.add.manual")}
              </Button>
              {info.signIn === "terminal" ? null : (
                <Button disabled={busy} onClick={() => void add(true)}>
                  <ProviderIcon driver={draft.driver} />
                  {t("ai.signIn", { account: info.account })}
                </Button>
              )}
            </DialogFooter>
          </>
        ) : (
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (step === 1) setStep(2);
              else void add(false);
            }}
          >
            {step === 1 ? (
              <>
                <div className="grid gap-1.5">
                  <label
                    htmlFor={`${fieldId}-label`}
                    className="text-sm font-medium"
                  >
                    {t("ai.add.label")}
                  </label>
                  <Input
                    id={`${fieldId}-label`}
                    value={draft.label}
                    required
                    maxLength={80}
                    autoFocus
                    onChange={(e) => patch({ label: e.target.value })}
                  />
                  <p className="text-muted-foreground text-xs">
                    {t("ai.add.labelHint")}
                  </p>
                </div>
                <div className="grid gap-1.5">
                  <label
                    htmlFor={`${fieldId}-id`}
                    className="text-sm font-medium"
                  >
                    {t("ai.add.id")}
                  </label>
                  <Input
                    id={`${fieldId}-id`}
                    value={draft.id}
                    required
                    spellCheck={false}
                    className="font-mono text-xs"
                    aria-invalid={idProblem !== null}
                    aria-describedby={`${fieldId}-id-hint`}
                    onChange={(e) => rename(e.target.value)}
                  />
                  <p
                    id={`${fieldId}-id-hint`}
                    className={
                      idProblem
                        ? "text-destructive text-xs"
                        : "text-muted-foreground text-xs"
                    }
                  >
                    {t(idProblem ?? "ai.add.idHint")}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium">
                      {t("ai.field.accent")}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {t("ai.field.accentHint")}
                    </p>
                  </div>
                  <AccentPicker
                    value={draft.accent}
                    onChange={(accent) => patch({ accent })}
                  />
                </div>
              </>
            ) : (
              runtimeFields(draft.driver, t).map((field) => (
                <div key={field.key} className="grid gap-1.5">
                  <label
                    htmlFor={`${fieldId}-${field.key}`}
                    className="text-sm font-medium"
                  >
                    {field.label}
                  </label>
                  <Input
                    id={`${fieldId}-${field.key}`}
                    value={draft[field.key]}
                    placeholder={field.placeholder}
                    spellCheck={false}
                    autoComplete="off"
                    className="font-mono text-xs"
                    onChange={(e) => patch({ [field.key]: e.target.value })}
                  />
                  <p className="text-muted-foreground text-xs">{field.hint}</p>
                </div>
              ))
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                className="sm:mr-auto"
                onClick={() => setStep(step - 1)}
              >
                {t("ai.add.back")}
              </Button>
              <Button type="submit" disabled={busy || idProblem !== null}>
                {t(step === 1 ? "ai.add.next" : "ai.add.create")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
