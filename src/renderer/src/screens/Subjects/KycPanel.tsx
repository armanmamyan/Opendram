import { useState } from "react";
import { toast } from "sonner";
import { useI18n } from "@apollo/kit";
import type { Subject } from "@apollo/engine/schema";
import { Button } from "@/components/ui/button";
import { Copy, RefreshCw, ShieldCheck, Link2, FilePen } from "lucide-react";
import { call, errorText } from "../../lib/casp";
import { useApp, useOp } from "../../lib/store";
import { useRouter } from "../../lib/router";
import { fmtDate, fmtDateTime } from "../../lib/format";
import { enumLabel } from "../../i18n";
import { ErrorBanner, SectionTitle, useLocale } from "../../components/bits";
import {
  KycBadge,
  KycOverrideDialog,
  ManualKycDialog,
  sumsubActive,
  sumsubErrorText,
  SumsubRiskSignals,
  useKycConfig,
} from "../../components/kyc";
import type { SumsubOutcome } from "../../../../shared/host-ops";

/**
 * The user page KYC block (spec §3.7, §7.7): badge, current applicant, link
 * with Copy + expiry, Fetch, new link / retry, manual fallback, and the
 * compliance override. Desktop has no webhook, so Fetch is the only path.
 */
export function KycPanel({ subject }: { subject: Subject }) {
  const { t } = useI18n();
  const locale = useLocale();
  const { settings, workspace } = useApp();
  const { route, setQuery } = useRouter();
  const id = subject.id;
  const { data: cfg } = useKycConfig();
  const { data: applicants } = useOp(
    () => call("applicant.list", { subjectId: id }),
    [id],
  );
  const { data: history } = useOp(
    () => call("kyc.history", { subjectId: id }),
    [id],
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);

  const current =
    applicants?.find((a) => a.id === subject.currentApplicantId) ?? null;
  const role = settings?.deskRole ?? "owner";
  const canOverride = role === "owner" || role === "compliance";
  const connected = sumsubActive(cfg);
  const readOnly = subject.seed || Boolean(subject.deletedAt);
  const approved = subject.kycStatus === "approved";

  const banner = route.query.get("kyc");
  const bannerCode = route.query.get("code");
  const dismissBanner = () =>
    setQuery({ kyc: null, code: null, status: null }, { replace: true });

  async function runSumsub(
    key: string,
    fn: () => Promise<SumsubOutcome>,
    okText?: string,
  ) {
    setBusy(key);
    setError(null);
    try {
      const out = await fn();
      if (!out.ok) setError(sumsubErrorText(t, out, cfg?.sumsub?.levelName));
      else {
        dismissBanner();
        if (okText) toast.success(okText);
      }
    } catch (err) {
      setError(errorText(err, locale));
    } finally {
      setBusy(null);
    }
  }

  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t("kyc.panel.copied"));
    } catch {
      window.prompt(t("kyc.panel.link"), url);
    }
  }

  const bannerText =
    banner === "linked"
      ? t("kyc.banner.linked")
      : banner === "manual"
        ? t("kyc.banner.manual", {
            status: enumLabel(route.query.get("status") ?? "", locale),
          })
        : banner === "failed"
          ? `${t("kyc.banner.failed")} ${
              sumsubErrorText(
                t,
                { code: bannerCode, detail: null },
                cfg?.sumsub?.levelName,
              ) ?? ""
            }`
          : null;

  const isSumsub = current?.provider === "sumsub";
  const link =
    isSumsub && current?.lastLinkUrl && !current.linkExpired
      ? current.lastLinkUrl
      : null;
  const needsNewLink =
    isSumsub &&
    (current?.linkExpired ||
      current?.kycStatus === "need_docs" ||
      !current?.lastLinkUrl);

  return (
    <section
      className="border-border bg-card space-y-3 rounded-md border p-4"
      data-tour="kyc-panel"
      aria-labelledby="kyc-panel-title"
    >
      <div className="flex flex-wrap items-center gap-2">
        <SectionTitle>
          <span id="kyc-panel-title">{t("kyc.panel.title")}</span>
        </SectionTitle>
        <KycBadge
          status={subject.kycStatus}
          overridden={subject.kycOverridden}
        />
        {current?.linkExpired ? (
          <span className="desktop-status" data-tone="caution">
            {t("kyc.panel.expired")}
          </span>
        ) : null}
      </div>

      {bannerText ? (
        <div
          role="status"
          className={
            banner === "failed"
              ? "border-destructive/40 bg-destructive/10 text-destructive rounded-md border px-3 py-2 text-sm"
              : "border-border bg-muted/40 rounded-md border px-3 py-2 text-sm"
          }
        >
          {bannerText}
        </div>
      ) : null}
      <ErrorBanner message={error} />

      {current ? (
        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-muted-foreground text-xs">
            {t("kyc.panel.method")}
          </dt>
          <dd>{enumLabel(current.provider, locale)}</dd>
          {isSumsub ? (
            <>
              <dt className="text-muted-foreground text-xs">
                {t("kyc.panel.level")}
              </dt>
              <dd className="mono text-xs">{current.levelName}</dd>
            </>
          ) : null}
          {current.docType ? (
            <>
              <dt className="text-muted-foreground text-xs">
                {t("kyc.panel.doc")}
              </dt>
              <dd className="text-xs">
                {enumLabel(current.docType, locale)}
                {current.docCountry ? ` · ${current.docCountry}` : ""}
                {current.docValidUntil
                  ? ` · ${fmtDate(current.docValidUntil, locale)}`
                  : ""}
                {current.nameOnDoc ? ` · ${current.nameOnDoc}` : ""}
              </dd>
            </>
          ) : null}
          <dt className="text-muted-foreground text-xs">
            {t("kyc.panel.aml")}
          </dt>
          <dd className="text-xs">{enumLabel(current.amlStatus, locale)}</dd>
          {current.overridden && current.overrideReason ? (
            <dd className="text-muted-foreground col-span-2 text-xs">
              {t("kyc.panel.overrideReason", {
                reason: current.overrideReason,
              })}
            </dd>
          ) : null}
          {current.lastFetchedAt ? (
            <dd className="text-muted-foreground col-span-2 text-xs">
              {t("kyc.panel.lastFetched", {
                when: fmtDateTime(current.lastFetchedAt, locale),
              })}
            </dd>
          ) : null}
        </dl>
      ) : (
        <p className="text-muted-foreground text-sm">{t("kyc.panel.none")}</p>
      )}
      {current && isSumsub ? <SumsubRiskSignals applicant={current} /> : null}

      {link ? (
        <div className="border-border bg-muted/30 flex flex-wrap items-center gap-2 rounded-md border px-3 py-2">
          <Link2 className="size-4 shrink-0" aria-hidden />
          <span
            className="mono selectable min-w-0 flex-1 truncate text-xs"
            title={link}
          >
            {link}
          </span>
          <span className="text-muted-foreground text-xs">
            {t("kyc.panel.expires", {
              when: fmtDateTime(current?.lastLinkExpiresAt, locale),
            })}
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void copyLink(link)}
          >
            <Copy aria-hidden /> {t("kyc.panel.copy")}
          </Button>
        </div>
      ) : null}

      {!readOnly ? (
        <div className="flex flex-wrap gap-2">
          {isSumsub && current && (!workspace || canOverride) ? (
            <Button
              size="sm"
              variant="outline"
              disabled={busy !== null}
              onClick={() =>
                void runSumsub(
                  "fetch",
                  () => call("kyc.sumsub.fetch", { applicantId: current.id }),
                  t("kyc.panel.fetched"),
                )
              }
            >
              <RefreshCw aria-hidden /> {t("kyc.panel.fetch")}
            </Button>
          ) : null}
          {isSumsub && current && needsNewLink && !approved ? (
            <Button
              size="sm"
              variant="outline"
              disabled={busy !== null}
              onClick={() =>
                void runSumsub("link", () =>
                  call("kyc.sumsub.link", { applicantId: current.id }),
                )
              }
            >
              <Link2 aria-hidden />{" "}
              {current.lastLinkUrl
                ? t("kyc.panel.newLink")
                : t("kyc.panel.retry")}
            </Button>
          ) : null}
          {!isSumsub && connected && !approved ? (
            <Button
              size="sm"
              variant="outline"
              disabled={busy !== null}
              onClick={() =>
                void runSumsub("start", () =>
                  call("kyc.sumsub.start", { subjectId: id }),
                )
              }
            >
              <Link2 aria-hidden />{" "}
              {banner === "failed"
                ? t("kyc.panel.retry")
                : t("kyc.panel.startSumsub")}
            </Button>
          ) : null}
          {!approved ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setManualOpen(true)}
            >
              <FilePen aria-hidden /> {t("kyc.panel.useManual")}
            </Button>
          ) : null}
          {!approved && canOverride ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setOverrideOpen(true)}
            >
              <ShieldCheck aria-hidden /> {t("kyc.panel.override")}
            </Button>
          ) : null}
        </div>
      ) : null}
      {isSumsub && !approved ? (
        <p className="text-muted-foreground text-xs">
          {t(
            workspace && !canOverride
              ? "workspace.kycOperator"
              : "kyc.panel.fetchHint",
          )}
        </p>
      ) : null}

      {history && history.length ? (
        <details className="text-sm">
          <summary className="text-muted-foreground cursor-default text-xs">
            {t("kyc.panel.history")} · {history.length}
          </summary>
          <ol className="divide-border mt-2 divide-y">
            {history.map((e) => {
              const status =
                (e.payload.kyc_status as string | undefined) ??
                (e.payload.to_kyc_status as string | undefined);
              return (
                <li
                  key={e.id}
                  className="flex flex-wrap items-center gap-2 py-1.5 text-xs"
                >
                  <span className="text-muted-foreground w-36 shrink-0">
                    {fmtDateTime(e.at, locale)}
                  </span>
                  <span className="font-medium">
                    {t(`kyc.event.${e.type}`)}
                  </span>
                  {status ? <span>→ {enumLabel(status, locale)}</span> : null}
                  <span className="text-muted-foreground ml-auto">
                    {t(`workspace.role.${e.actorRole}`)}
                  </span>
                </li>
              );
            })}
          </ol>
        </details>
      ) : null}

      <KycOverrideDialog
        open={overrideOpen}
        onOpenChange={setOverrideOpen}
        subjectId={id}
        subjectName={subject.displayName}
        onDone={dismissBanner}
      />
      <ManualKycDialog
        open={manualOpen}
        onOpenChange={setManualOpen}
        subject={subject}
        onDone={dismissBanner}
      />
    </section>
  );
}
