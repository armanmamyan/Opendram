import { Input } from "../../components/controls";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@apollo/kit";
import { PageHeader } from "../../components/PageHeader";
import { Button } from "@/components/ui/button";
import { call } from "../../lib/casp";
import { packReferenceQuoteCcy } from "@apollo/engine/schema";
import { useOp, useApp } from "../../lib/store";
import { useRefRateText } from "../../lib/useRefRateText";
import { useRouter } from "../../lib/router";
import { listHref } from "../../lib/workspace-href";
import {
  Address,
  ConfirmDialog,
  ErrorBanner,
  Field,
  Money,
  OtherFields,
  Pill,
  otherFields,
  useLocale,
} from "../../components/bits";
import { AttachModal, type AttachMode } from "../../components/AttachModal";
import { fmtDate, fmtDateTime, formatMinor } from "../../lib/format";
import { enumLabel } from "../../i18n";
import { TransactionForm } from "./TransactionForm";
import { RiskFactors } from "./RiskFactors";
import { OpenCases } from "../../components/OpenCases";
import { RiskAssessments } from "../../components/risk";
import { ExportMenu } from "../../components/exports";
import { DEAL_LEDGER_KEYS } from "@apollo/engine/deal";
import { DealForm } from "./deal/DealForm";
import { DealDetail } from "./deal/DealDetail";
import { DealOperational } from "./deal/DealOperational";
import { dealAssetLabel } from "./deal/deal-format";

const KNOWN_TX_KEYS = new Set([
  "id",
  "schemaVersion",
  "localNo",
  "orderId",
  "orderRole",
  "status",
  "bookedAt",
  "valueAt",
  "direction",
  "kind",
  "asset",
  "assetOut",
  "qty",
  "qtyOut",
  "price",
  "quoteCcy",
  "notionalQuote",
  "fee",
  "feeCcy",
  "settlement",
  "venue",
  "onChain",
  "txRef",
  "fromWalletId",
  "toWalletId",
  "primarySubjectId",
  "counterpartySubjectId",
  "note",
  "extras",
  "replacesId",
  "seed",
  "createdAt",
  "updatedAt",
  "updatedBy",
  "rev",
  "prevHash",
  "hash",
  "primarySubjectName",
  "counterpartySubjectName",
  "fromWalletLabel",
  "toWalletLabel",
  "replacedById",
  "network",
  "calcRateNum",
  "calcRateDate",
  "calcRateId",
  "txRateNum",
  "startedAt",
  "endedAt",
  "deal",
  "operational",
]);
/** A deal row shows its economics from `deal`; the mirrored fields are noise. */
const KNOWN_DEAL_TX_KEYS = new Set([...KNOWN_TX_KEYS, ...DEAL_LEDGER_KEYS]);

// ---- detail -----------------------------------------------------------------

export function TransactionDetail({ id }: { id: string }) {
  const { t } = useI18n();
  const { workspace, pack } = useApp();
  const mayReview = workspace?.profile.role !== "operator";
  const refCcy = pack ? packReferenceQuoteCcy(pack) : "";
  const rateText = useRefRateText();
  const locale = useLocale();
  const { route, navigate } = useRouter();
  const { data, error, reload } = useOp(() => call("tx.get", { id }), [id]);
  const kytRef = useRef<HTMLDivElement>(null);
  const focusKyt = route.query.get("tab") === "kyt" && !!data;
  useEffect(() => {
    if (focusKyt) kytRef.current?.scrollIntoView({ block: "start" });
  }, [focusKyt]);
  const [voiding, setVoiding] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [reason, setReason] = useState("");
  const [attach, setAttach] = useState<AttachMode | null>(null);
  if (error)
    return (
      <div className="p-6">
        <ErrorBanner message={error} />
      </div>
    );
  if (!data)
    return (
      <div className="text-muted-foreground p-6 text-sm">
        {t("common.loading")}
      </div>
    );
  if ("isDraft" in data) {
    return (
      <div className="p-6">
        <PageHeader
          title={`${t("tx.status.draft")} · ${data.asset}`}
          description={t("tx.detail.draft")}
          actions={
            <>
              <Button
                variant="outline"
                onClick={() => navigate(`/transactions/new?draft=${id}`)}
              >
                {t("tx.detail.editDraft")}
              </Button>
              <Button
                variant="ghost"
                onClick={() =>
                  void call("tx.draft.delete", { id }).then(() =>
                    navigate(listHref("/transactions", route.query)),
                  )
                }
              >
                {t("tx.detail.deleteDraft")}
              </Button>
            </>
          }
        />
        {data.deal ? <DealDetail deal={data.deal} /> : null}
      </div>
    );
  }
  if (adjusting && mayReview)
    return data.deal ? (
      <DealForm adjustOf={data} />
    ) : (
      <TransactionForm adjustOf={data} />
    );
  const tx = data;
  const canReplace =
    mayReview &&
    (tx.status === "posted" || tx.status === "adjustment") &&
    !tx.replacedById &&
    !tx.seed;
  const rows: [string, React.ReactNode][] = [
    ...(tx.orderId
      ? [
          [
            t("orders.col.order"),
            <button
              type="button"
              key="order"
              className="text-primary hover:underline"
              onClick={() => navigate("/orders/" + tx.orderId)}
            >
              {t("orders.title")} ↗
            </button>,
          ] as [string, React.ReactNode],
        ]
      : []),
    [t("common.status"), <Pill key="s" kind="tx" value={tx.status} />],
    [
      t("tx.form.bookedAt"),
      <span key="b" className="num">
        {fmtDateTime(tx.bookedAt, locale)}
      </span>,
    ],
    ...(tx.startedAt || tx.endedAt
      ? ([
          [
            t("tx.detail.period"),
            <span key="p" className="num">
              {tx.startedAt ? fmtDateTime(tx.startedAt, locale) : "…"} →{" "}
              {tx.endedAt ? fmtDateTime(tx.endedAt, locale) : "…"}
            </span>,
          ],
        ] as [string, React.ReactNode][])
      : []),
    [
      t("tx.form.direction"),
      `${enumLabel(tx.direction, locale)} · ${enumLabel(tx.kind, locale)}`,
    ],
    // A deal row shows these from its deal block below the header instead.
    ...(tx.deal
      ? []
      : ([
          [
            t("tx.form.asset"),
            <span key="a" className="mono">
              {tx.asset}
              {tx.assetOut ? ` → ${tx.assetOut}` : ""}
            </span>,
          ],
          ...(tx.network
            ? ([
                [
                  t("tx.form.network"),
                  <span key="nw" className="mono">
                    {enumLabel(tx.network, locale)}
                  </span>,
                ],
              ] as [string, React.ReactNode][])
            : []),
          [t("tx.form.qty"), <Money key="q" value={tx.qty} />],
          ...(tx.qtyOut
            ? ([
                [t("tx.form.qtyOut"), <Money key="qo" value={tx.qtyOut} />],
              ] as [string, React.ReactNode][])
            : []),
          [
            t("tx.form.price"),
            <Money key="p" value={tx.price} ccy={tx.quoteCcy} />,
          ],
          ...(tx.calcRateNum
            ? ([
                [
                  rateText("tx.form.calcRate"),
                  <span key="cr" className="num">
                    {tx.calcRateNum} {refCcy}
                    <span className="text-muted-foreground text-xs">
                      {" "}
                      · {fmtDate(tx.calcRateDate, locale)}
                    </span>
                  </span>,
                ],
              ] as [string, React.ReactNode][])
            : []),
          ...(tx.txRateNum
            ? ([
                [
                  t("tx.form.txRate"),
                  <span key="tr" className="num">
                    {tx.txRateNum} {tx.quoteCcy}
                  </span>,
                ],
              ] as [string, React.ReactNode][])
            : []),
          [
            t("tx.form.notional"),
            <Money key="n" value={tx.notionalQuote} ccy={tx.quoteCcy} />,
          ],
          [
            t("tx.form.feeBlock"),
            tx.feeAmountMinor != null ? (
              <span key="fb" className="num">
                {formatMinor(
                  tx.feeAmountMinor,
                  tx.feeDecimals ?? 0,
                  tx.feeAsset,
                )}
                {tx.feeType ? ` · ${enumLabel(tx.feeType, locale)}` : ""}
                {tx.vatAmountMinor != null
                  ? ` · ${t("tx.form.vatShort")} ${formatMinor(tx.vatAmountMinor, tx.feeDecimals ?? 0, tx.feeAsset)}`
                  : ""}
              </span>
            ) : (
              <Money key="f" value={tx.fee} ccy={tx.feeCcy} />
            ),
          ],
          ...(tx.providedAsset
            ? ([
                [
                  t("tx.form.provided"),
                  <span key="pr" className="num">
                    {formatMinor(
                      tx.providedAmountMinor,
                      tx.providedDecimals ?? 0,
                      tx.providedAsset,
                    )}
                    {tx.providedRail
                      ? ` · ${enumLabel(tx.providedRail, locale)}`
                      : ""}
                  </span>,
                ],
              ] as [string, React.ReactNode][])
            : []),
          ...(tx.disbursedAsset
            ? ([
                [
                  t("tx.form.disbursed"),
                  <span key="ds" className="num">
                    {formatMinor(
                      tx.disbursedAmountMinor,
                      tx.disbursedDecimals ?? 0,
                      tx.disbursedAsset,
                    )}
                    {tx.disbursedRail
                      ? ` · ${enumLabel(tx.disbursedRail, locale)}`
                      : ""}
                  </span>,
                ],
              ] as [string, React.ReactNode][])
            : []),
        ] as [string, React.ReactNode][])),
    [
      t("tx.form.settlement"),
      `${enumLabel(tx.settlement, locale)} · ${enumLabel(tx.venue, locale)}${tx.onChain ? ` · ${t("tx.form.onChain")}` : ""}`,
    ],
    [
      t("tx.form.txRef"),
      tx.txRef ? <Address key="r" value={tx.txRef} full /> : "—",
    ],
    [
      t("tx.form.primarySubject"),
      tx.primarySubjectId ? (
        <button
          key="ps"
          type="button"
          className="font-medium hover:underline"
          onClick={() => navigate(`/subjects/${tx.primarySubjectId}`)}
        >
          {tx.primarySubjectName}
        </button>
      ) : tx.kind === "internal" ? (
        enumLabel("internal", locale)
      ) : (
        <span className="text-warning-text">—</span>
      ),
    ],
    [
      t("tx.form.counterparty"),
      tx.counterpartySubjectId ? (
        <button
          key="cs"
          type="button"
          className="hover:underline"
          onClick={() => navigate(`/subjects/${tx.counterpartySubjectId}`)}
        >
          {tx.counterpartySubjectName}
        </button>
      ) : (
        "—"
      ),
    ],
    [
      t("tx.form.fromWallet"),
      tx.fromWalletId ? (
        <button
          key="fw"
          type="button"
          className="mono hover:underline"
          onClick={() => navigate(`/wallets/${tx.fromWalletId}`)}
        >
          {tx.fromWalletLabel}
        </button>
      ) : (
        "—"
      ),
    ],
    [
      t("tx.form.toWallet"),
      tx.toWalletId ? (
        <button
          key="tw"
          type="button"
          className="mono hover:underline"
          onClick={() => navigate(`/wallets/${tx.toWalletId}`)}
        >
          {tx.toWalletLabel}
        </button>
      ) : (
        "—"
      ),
    ],
    [
      t("tx.form.note"),
      <span key="note" className="selectable whitespace-pre-wrap">
        {tx.note || "—"}
      </span>,
    ],
    ...(tx.replacesId
      ? ([
          [
            t("tx.detail.replaces").split(" ")[0]!,
            <button
              key="rp"
              type="button"
              className="mono hover:underline"
              onClick={() => navigate(`/transactions/${tx.replacesId}`)}
            >
              {tx.replacesId}
            </button>,
          ],
        ] as [string, React.ReactNode][])
      : []),
    ...(tx.replacedById
      ? ([
          [
            t("tx.detail.replaced").split(" ")[0]!,
            <button
              key="rb"
              type="button"
              className="mono hover:underline"
              onClick={() => navigate(`/transactions/${tx.replacedById}`)}
            >
              {tx.replacedById}
            </button>,
          ],
        ] as [string, React.ReactNode][])
      : []),
    [
      t("tx.detail.hash"),
      <span key="h" className="mono selectable break-all text-xs">
        {tx.hash}
      </span>,
    ],
    [
      t("tx.detail.prevHash"),
      <span key="ph" className="mono selectable break-all text-xs">
        {tx.prevHash}
      </span>,
    ],
    [
      t("common.created"),
      <span key="c" className="num">
        {fmtDateTime(tx.createdAt, locale)} · {tx.updatedBy}
      </span>,
    ],
  ];
  return (
    <div className="mx-auto max-w-3xl p-6" data-tour="tx-detail">
      <PageHeader
        title={
          tx.deal
            ? `#${tx.localNo} · ${enumLabel(tx.direction, locale)} · ${dealAssetLabel(tx.deal, t)}`
            : `#${tx.localNo} · ${enumLabel(tx.direction, locale)} ${tx.qty} ${tx.asset}`
        }
        description={tx.id}
        actions={
          <>
            <ExportMenu scope={{ txIds: [tx.id] }} />
            {canReplace ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setAdjusting(true)}
                >
                  {t("tx.detail.adjust")}
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setVoiding(true)}
                >
                  {t("tx.detail.void")}
                </Button>
              </>
            ) : null}
          </>
        }
      />
      <OpenCases txId={tx.id} />
      {tx.deal ? (
        <>
          <DealOperational
            tx={tx}
            readOnly={tx.seed || tx.status === "void" || !!tx.replacedById}
            exportFailed={route.query.get("export") === "failed"}
            onChanged={reload}
          />
          <DealDetail deal={tx.deal} />
        </>
      ) : null}
      <dl className="border-border bg-card grid grid-cols-[180px_1fr] gap-x-4 gap-y-2 rounded-md border p-4 text-sm">
        {rows.map(([k, v], i) => (
          <div key={`${k}-${i}`} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <OtherFields
        entries={otherFields(
          tx as unknown as Record<string, unknown>,
          tx.deal ? KNOWN_DEAL_TX_KEYS : KNOWN_TX_KEYS,
        )}
      />
      {tx.status !== "void" ? (
        <>
          <div ref={kytRef}>
            <RiskFactors txId={tx.id} readOnly={tx.seed || !mayReview} />
          </div>
          <div className="mt-6">
            <RiskAssessments
              targetKind="tx"
              targetId={tx.id}
              readOnly={tx.seed || !mayReview}
            />
          </div>
        </>
      ) : null}
      {!tx.seed ? (
        <div className="mt-3 flex gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setAttach({ kind: "subjectToTx", txId: id })}
          >
            {t("tx.detail.attachSubject")}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setAttach({ kind: "walletToTx", txId: id })}
          >
            {t("tx.detail.attachWallet")}
          </Button>
        </div>
      ) : null}
      <ConfirmDialog
        open={voiding}
        onOpenChange={setVoiding}
        title={t("tx.detail.voidTitle")}
        body={t("tx.detail.voidBody")}
        destructive
        confirmLabel={t("tx.detail.void")}
        onConfirm={async () => {
          const row = await call("tx.void", { id, reason: reason || "void" });
          navigate(`/transactions/${row.id}`);
        }}
      >
        <Field label={t("common.reason")} htmlFor="void-reason">
          <Input
            id="void-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="h-8"
            autoFocus
          />
        </Field>
      </ConfirmDialog>
      <AttachModal
        mode={attach}
        onClose={() => setAttach(null)}
        onDone={reload}
      />
    </div>
  );
}
