import { RecordWorkspace } from "../../components/RecordWorkspace";
import { useRouter } from "../../lib/router";
import { useApp, useOp } from "../../lib/store";
import { call } from "../../lib/casp";
import { useI18n } from "@apollo/kit";
import { OrdersList } from "./OrdersList";
import { OrderDetail } from "./OrderDetail";

export function OrdersWorkspace() {
  const { route } = useRouter();
  const { auth, workspace } = useApp();
  const { t } = useI18n();
  const subjectId = route.query.get("subject") ?? undefined;
  const id = route.segments[1];
  const queue = useOp(() => call("order.queue", { subjectId }), [subjectId]);
  const name = (key?: string) =>
    !key
      ? t("orders.unassigned")
      : !workspace && key === queue.data?.me
        ? auth?.displayName || auth?.email || t("orders.me")
        : (queue.data?.operators.find((op) => op.id === key)?.name ??
          t("orders.former"));
  return (
    <RecordWorkspace
      base="/orders"
      list={<OrdersList {...queue} name={name} />}
      detail={
        id ? (
          <OrderDetail
            key={id}
            id={id}
            name={name}
            me={queue.data?.me}
            refresh={queue.reload}
          />
        ) : undefined
      }
    />
  );
}
