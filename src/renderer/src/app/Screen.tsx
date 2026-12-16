import { RecordWorkspace } from "../components/RecordWorkspace";
import { useRouter } from "../lib/router";
import { CaseDetail, CasesList } from "../screens/Cases";
import { Dashboard } from "../screens/Dashboard";
import { Exports } from "../screens/Exports";
import { Help } from "../screens/Help";
import { Rates } from "../screens/Rates";
import { OrderDetail, OrdersList } from "../screens/Orders";
import { Settings } from "../screens/Settings";
import { SubjectDetail, SubjectsList } from "../screens/Subjects";
import {
  TransactionDetail,
  TransactionForm,
  TransactionsList,
} from "../screens/Transactions";
import { WalletDetail, WalletsList } from "../screens/Wallets";

export function Screen() {
  const { route } = useRouter();
  const [head, id] = route.segments;
  switch (head) {
    case undefined:
      return <Dashboard />;
    case "subjects":
      return (
        <RecordWorkspace
          base="/subjects"
          list={<SubjectsList />}
          detail={id ? <SubjectDetail key={id} id={id} /> : undefined}
        />
      );
    case "wallets":
      return (
        <RecordWorkspace
          base="/wallets"
          list={<WalletsList />}
          detail={id ? <WalletDetail key={id} id={id} /> : undefined}
        />
      );
    case "transactions":
      return (
        <RecordWorkspace
          base="/transactions"
          wide={id === "new"}
          list={<TransactionsList />}
          detail={
            id === "new" ? (
              <TransactionForm
                key={route.query.get("draft") ?? "new"}
                draftId={route.query.get("draft") ?? undefined}
              />
            ) : id ? (
              <TransactionDetail key={id} id={id} />
            ) : undefined
          }
        />
      );
    case "cases":
      return (
        <RecordWorkspace
          base="/cases"
          list={<CasesList />}
          detail={id ? <CaseDetail key={id} id={id} /> : undefined}
        />
      );
    case "rates":
      return <Rates />;
    case "orders":
      return (
        <RecordWorkspace
          base="/orders"
          list={<OrdersList />}
          detail={id ? <OrderDetail key={id} id={id} /> : undefined}
        />
      );
    case "exports":
      return <Exports />;
    case "settings":
      return <Settings />;
    case "help":
      return <Help />;
    default:
      return <Dashboard />;
  }
}
