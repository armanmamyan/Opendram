import { useI18n } from "@apollo/kit";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "../../components/bits";
import { call } from "../../lib/casp";
import { useOp } from "../../lib/store";
import { useRouter } from "../../lib/router";
import { TransactionForm } from "./TransactionForm";
import { DealForm } from "./deal/DealForm";
import { dealPrefillFromOrder } from "./deal/order-prefill";

/**
 * /transactions/new. Customer deals (buy, sell, exchange, consultancy) open
 * the deal form. The ledger form stays for everything else:
 * `?ledger=1` (transfers, fees, internal moves, adjustment/other rows),
 * drafts saved without a deal, liquidity sourcing for an order and orders
 * that are not customer deals.
 */
export function NewTransaction() {
  const { t } = useI18n();
  const { route, navigate } = useRouter();
  const draftId = route.query.get("draft") ?? undefined;
  const orderId = draftId ? null : route.query.get("order");
  const sourcing = route.query.get("orderRole") === "sourcing";
  const ledgerAsked = route.query.get("ledger") === "1";
  const { data: draft, error: draftError } = useOp(
    async () => (draftId ? call("tx.get", { id: draftId }) : null),
    [draftId],
  );
  const { data: order, error: orderError } = useOp(
    async () =>
      orderId && !sourcing ? call("order.get", { id: orderId }) : null,
    [orderId, sourcing],
  );

  if (draftError || orderError)
    return (
      <div className="p-6">
        <ErrorBanner message={draftError ?? orderError} />
      </div>
    );
  const waiting = (draftId && !draft) || (orderId && !sourcing && !order);
  if (waiting)
    return (
      <div className="text-muted-foreground p-6 text-sm">
        {t("common.loading")}
      </div>
    );

  const ledgerForm =
    ledgerAsked ||
    sourcing ||
    (draft ? !draft.deal : false) ||
    (order ? dealPrefillFromOrder(order.meta) === null : false);
  if (!ledgerForm) return <DealForm draftId={draftId} />;
  return (
    <div>
      {ledgerAsked ? (
        <div className="mx-auto max-w-3xl px-6 pt-4">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => navigate("/transactions/new")}
          >
            <ArrowLeft aria-hidden /> {t("deal.backToDeal")}
          </Button>
        </div>
      ) : null}
      <TransactionForm draftId={draftId} />
    </div>
  );
}
