import { useI18n } from "@apollo/kit";
import type { Deal, DealMovement } from "@apollo/engine/deal";
import { Address, useLocale } from "../../../components/bits";
import { KycBadge } from "../../../components/kyc";
import { enumLabel } from "../../../i18n";
import { fmtDate, fmtDateTime, fmtMoney } from "../../../lib/format";
import { useRouter } from "../../../lib/router";
import { useRefRateText } from "../../../lib/useRefRateText";
import { DealSummary } from "./DealSummary";
import { fmtDealMoney } from "./deal-format";

/**
 * A deal as stored: rows, rates, charges and totals, plus the facts frozen
 * when it was posted (customer, KYC, operator). Reads only the row itself.
 */
export function DealDetail({ deal }: { deal: Deal }) {
  const { t } = useI18n();
  const locale = useLocale();
  const { navigate } = useRouter();
  const rateText = useRefRateText();
  const ccy = deal.valuationCcy;
  const snap = deal.snapshot ?? null;
  const accounts = snap?.org.accounts ?? [];
  const accountLabel = (ref: string | null | undefined) => {
    const a = accounts.find((x) => x.id === ref);
    return a ? `${a.label || a.bank} · ${a.account} · ${a.ccy}` : (ref ?? "—");
  };
  const movement = (m: DealMovement, side: "gives" | "receives") => {
    const d = m.destination;
    return (
      <li
        key={m.id}
        className="border-border space-y-1 border-b py-2 last:border-b-0"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="mono">
            {m.asset || "—"}
            {m.network ? ` · ${enumLabel(m.network, locale)}` : ""}
          </span>
          <span className="num">
            {fmtMoney(m.qty ?? "0")} × {fmtMoney(m.rate ?? "0", ccy)} ={" "}
            <span className="font-medium">
              {fmtDealMoney(m.valueMinor ?? 0, ccy)}
            </span>
          </span>
        </div>
        <div className="text-muted-foreground flex flex-wrap gap-x-3 text-xs">
          {d ? (
            <span>
              {enumLabel(d.kind, locale)}:{" "}
              {d.kind.endsWith("_wallet") ? (
                d.walletId ? (
                  <button
                    type="button"
                    className="mono hover:underline"
                    onClick={() => navigate(`/wallets/${d.walletId}`)}
                  >
                    {d.address || d.walletId}
                  </button>
                ) : (
                  <Address value={d.address ?? ""} />
                )
              ) : d.kind === "company_account" ? (
                accountLabel(d.accountRef)
              ) : (
                <span className="mono">{d.accountRef ?? "—"}</span>
              )}
            </span>
          ) : null}
          {m.referenceRate ? (
            <span className="num">
              {rateText("deal.detail.refRate")} {m.referenceRate.rate}{" "}
              {m.referenceRate.quote} · {fmtDate(m.referenceRate.date, locale)}
            </span>
          ) : null}
          {side === "gives" && m.sourceWalletId ? (
            <button
              type="button"
              className="hover:underline"
              onClick={() => navigate(`/wallets/${m.sourceWalletId}`)}
            >
              {t("deal.sourceWallet")} ↗
            </button>
          ) : null}
          {m.transferRef ? (
            <span className="mono">
              {t("deal.transferRef")}: {m.transferRef}
            </span>
          ) : null}
        </div>
      </li>
    );
  };
  const facts: [string, React.ReactNode][] = [
    ...(snap?.customer
      ? ([
          [
            t("deal.detail.customer"),
            <span key="c" className="flex flex-wrap items-center gap-2">
              <span>
                #{snap.customer.localNo} · {snap.customer.displayName}
              </span>
              <span className="text-muted-foreground text-xs">
                {enumLabel(snap.customer.docType, locale)}{" "}
                {snap.customer.docNumber}
              </span>
            </span>,
          ],
          [
            t("deal.detail.kycAtPosting"),
            <KycBadge
              key="k"
              status={snap.customer.kycStatus}
              overridden={snap.customer.kycOverridden}
            />,
          ],
        ] as [string, React.ReactNode][])
      : []),
    [t("deal.operator"), (snap?.operator ?? deal.operator).name || "—"],
    ...(deal.dueAt
      ? ([
          [
            t("deal.dueAt"),
            <span key="d" className="num">
              {fmtDateTime(deal.dueAt, locale)}
            </span>,
          ],
        ] as [string, React.ReactNode][])
      : []),
    ...(deal.fiat?.method
      ? ([
          [
            t("deal.detail.fiat"),
            <span key="f">
              {enumLabel(deal.fiat.method, locale)}
              {deal.fiat.destination
                ? ` · ${enumLabel(deal.fiat.destination, locale)}: ${
                    deal.fiat.destination === "company_account"
                      ? accountLabel(deal.fiat.accountRef)
                      : (deal.fiat.accountRef ?? "—")
                  }`
                : ""}
              {deal.fiat.railRef ? ` · ${deal.fiat.railRef}` : ""}
              {deal.fiat.sourceOfFunds
                ? ` · ${t("deal.sourceOfFunds")}: ${enumLabel(deal.fiat.sourceOfFunds, locale)}`
                : ""}
            </span>,
          ],
        ] as [string, React.ReactNode][])
      : []),
    ...(deal.charges.otherExpensesDescription
      ? ([
          [
            t("deal.otherExpensesDescription"),
            deal.charges.otherExpensesDescription,
          ],
        ] as [string, React.ReactNode][])
      : []),
    ...(deal.customerComment
      ? ([
          [
            t("deal.customerComment"),
            <span key="cc" className="selectable whitespace-pre-wrap">
              {deal.customerComment}
            </span>,
          ],
        ] as [string, React.ReactNode][])
      : []),
  ];
  const side = (key: "gives" | "receives") =>
    deal[key].length > 0 ? (
      <div>
        <h3 className="text-muted-foreground text-xs font-medium">
          {key === "gives" ? t("deal.gives") : t("deal.receives")}
        </h3>
        <ul>{deal[key].map((m) => movement(m, key))}</ul>
      </div>
    ) : null;
  return (
    <div className="mb-4 space-y-4">
      <section
        aria-label={t("deal.detail.movements")}
        className="border-border bg-card space-y-3 rounded-md border p-4 text-sm"
      >
        <h2 className="text-sm font-semibold">{t("deal.detail.movements")}</h2>
        {side("gives")}
        {side("receives")}
        {deal.services.length > 0 ? (
          <div>
            <h3 className="text-muted-foreground text-xs font-medium">
              {t("deal.services")}
            </h3>
            <ul>
              {deal.services.map((s) => (
                <li
                  key={s.id}
                  className="border-border flex justify-between gap-3 border-b py-2 last:border-b-0"
                >
                  <span>{s.name}</span>
                  <span className="num">
                    {fmtDealMoney(s.priceMinor ?? 0, ccy)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
      {deal.totals ? <DealSummary deal={deal} totals={deal.totals} /> : null}
      <dl className="border-border bg-card grid grid-cols-[180px_1fr] gap-x-4 gap-y-2 rounded-md border p-4 text-sm">
        {facts.map(([k, v], i) => (
          <div key={`${k}-${i}`} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="min-w-0">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
