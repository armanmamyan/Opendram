import {
  RecordDialog,
  RecordDialogContent,
  RecordDialogCancel,
} from "../../components/RecordDialog";
import { Input, Checkbox } from "../../components/controls";
import { useEffect, useState, useTransition } from "react";
import { useI18n } from "@apollo/kit";
import { PageHeader } from "../../components/PageHeader";
import {
  ADDRESS_TYPES,
  CHAINS,
  RISK_LEVELS,
  WALLET_STATUSES,
  type Wallet,
} from "@apollo/engine/schema";
import type { WalletListItem } from "@apollo/engine";
import type { EngineFailure } from "@apollo/engine/protocol";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Link2, Plus, Wallet as WalletIcon } from "lucide-react";
import { call, failureMessage } from "../../lib/casp";
import { useApp, useOp } from "../../lib/store";
import { useRouter } from "../../lib/router";
import {
  Address,
  DataTable,
  EmptyState,
  EnumSelect,
  ErrorBanner,
  Field,
  LocalNo,
  Money,
  Pill,
  SectionTitle,
  failureOf,
  useLocale,
  type Column,
} from "../../components/bits";
import { AttachModal, type AttachMode } from "../../components/AttachModal";
import { fmtDateTime } from "../../lib/format";
import { enumLabel } from "../../i18n";
import { WalletFormDialog } from "./WalletFormDialog";

export function WalletDetail({ id }: { id: string }) {
  const { t } = useI18n();
  const locale = useLocale();
  const { route, navigate, setQuery } = useRouter();
  const { data, error, reload } = useOp(
    () => call("graph.forWallet", { id }),
    [id],
  );
  const [attach, setAttach] = useState<AttachMode | null>(null);
  const [edit, setEdit] = useState(false);
  const requestedTab = route.query.get("tab");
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
  const w = data.wallet;
  // An organization wallet has no customers to list.
  const tab =
    w.organization || requestedTab === "transactions"
      ? "transactions"
      : "subjects";
  return (
    <div className="p-6">
      <PageHeader
        title={w.label || enumLabel(w.chain, locale)}
        description={`#${w.localNo} · ${enumLabel(w.chain, locale)} · ${enumLabel(w.network, locale)}`}
        actions={
          <>
            <span
              className="desktop-status"
              data-tone={w.owner === "unassigned" ? "caution" : "neutral"}
            >
              {t(`wallets.owner.${w.owner}.one`)}
            </span>
            <Pill kind="risk" value={w.risk} />
            <Pill kind="screening" value={w.screening.result} />
            {!w.seed ? (
              <Button variant="outline" size="sm" onClick={() => setEdit(true)}>
                {t("common.edit")}
              </Button>
            ) : null}
          </>
        }
      />
      <div className="border-border bg-card mb-4 rounded-md border px-4 py-3">
        <p className="text-muted-foreground text-xs">
          {t("wallets.col.address")}
        </p>
        <p className="mt-0.5">
          <Address value={w.address} full />
        </p>
      </div>
      <Tabs
        value={tab}
        onValueChange={(v) => setQuery({ tab: v }, { replace: true })}
      >
        <TabsList>
          {w.organization ? null : (
            <TabsTrigger value="subjects">
              {t("wallets.tab.subjects")}{" "}
              <span className="num text-muted-foreground ml-1">
                {data.subjects.length}
              </span>
            </TabsTrigger>
          )}
          <TabsTrigger value="transactions">
            {t("subjects.tab.transactions")}{" "}
            <span className="num text-muted-foreground ml-1">
              {data.transactions.length}
            </span>
          </TabsTrigger>
        </TabsList>
        <TabsContent value="subjects" className="mt-4">
          <SectionTitle
            actions={
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setAttach({ kind: "subjectToWallet", walletId: id })
                }
              >
                <Link2 aria-hidden /> {t("wallets.subjects.attach")}
              </Button>
            }
          >
            {t("wallets.tab.subjects")}
          </SectionTitle>
          {data.subjects.length ? (
            <ul className="border-border bg-card divide-y rounded-md border">
              {data.subjects.map((s) => (
                <li
                  key={s.id}
                  className="flex items-center gap-3 px-4 py-2 text-sm"
                >
                  <LocalNo n={s.localNo} />
                  <button
                    type="button"
                    className="font-medium hover:underline"
                    onClick={() => navigate(`/subjects/${s.id}`)}
                  >
                    {s.displayName}
                  </button>
                  <Pill kind="kyc" value={s.kycStatus} />
                  <span className="text-muted-foreground text-xs">
                    {enumLabel(s.link.role, locale)}
                  </span>
                  {s.link.shared ? (
                    <span className="text-warning-text text-xs">
                      {t("wallets.shared")}
                    </span>
                  ) : null}
                  <span className="flex-1" />
                  {!s.link.seed ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        void call("link.subjectWallet.remove", {
                          subjectId: s.id,
                          walletId: id,
                        }).then(reload)
                      }
                    >
                      {t("common.detach")}
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title={t("wallets.subjects.empty")}
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button
                    size="sm"
                    onClick={() =>
                      setAttach({ kind: "subjectToWallet", walletId: id })
                    }
                  >
                    {t("wallets.subjects.attach")}
                  </Button>
                  {!w.seed ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void call("wallet.upsert", {
                          wallet: { ...w, organization: true },
                          expectedRevision: w.rev,
                        }).then(reload)
                      }
                    >
                      {t("wallets.markOrganization")}
                    </Button>
                  ) : null}
                </div>
              }
            />
          )}
        </TabsContent>
        <TabsContent value="transactions" className="mt-4">
          <div className="border-border bg-card rounded-md border">
            <DataTable
              rows={data.transactions}
              rowKey={(x) => x.id}
              onOpen={(x) => navigate(`/transactions/${x.id}`)}
              empty={<EmptyState title={t("tx.empty")} />}
              columns={[
                {
                  key: "no",
                  header: "#",
                  width: "56px",
                  cell: (x) => <LocalNo n={x.localNo} />,
                },
                {
                  key: "booked",
                  header: t("tx.col.booked"),
                  cell: (x) => (
                    <span className="num">
                      {fmtDateTime(x.bookedAt, locale)}
                    </span>
                  ),
                },
                {
                  key: "status",
                  header: t("common.status"),
                  cell: (x) => <Pill kind="tx" value={x.status} />,
                },
                {
                  key: "dir",
                  header: t("tx.col.direction"),
                  cell: (x) => enumLabel(x.direction, locale),
                },
                {
                  key: "side",
                  header: t("attach.side"),
                  cell: (x) =>
                    x.fromWalletId === id && x.toWalletId === id
                      ? enumLabel("both", locale)
                      : x.fromWalletId === id
                        ? enumLabel("from", locale)
                        : x.toWalletId === id
                          ? enumLabel("to", locale)
                          : enumLabel("related", locale),
                },
                {
                  key: "asset",
                  header: t("tx.col.asset"),
                  cell: (x) => <span className="mono">{x.asset}</span>,
                },
                {
                  key: "qty",
                  header: t("tx.col.qty"),
                  align: "right",
                  cell: (x) => <Money value={x.qty} />,
                },
                {
                  key: "subject",
                  header: t("tx.col.subject"),
                  cell: (x) => x.primarySubjectName ?? "—",
                },
              ]}
            />
          </div>
        </TabsContent>
      </Tabs>
      <AttachModal
        mode={attach}
        onClose={() => setAttach(null)}
        onDone={reload}
      />
      <WalletFormDialog
        open={edit}
        onOpenChange={setEdit}
        existing={w}
        linkedCount={data.subjects.length}
        onSaved={reload}
      />
    </div>
  );
}
