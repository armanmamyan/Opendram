import { RecordWorkspace } from "../components/RecordWorkspace";
import { useRouter } from "../lib/router";
import { CaseDetail, CasesList } from "../screens/Cases";
import { Chat } from "../screens/Chat";
import { Dashboard } from "../screens/Dashboard";
import { Exports } from "../screens/Exports";
import { Help } from "../screens/Help";
import { Rates } from "../screens/Rates";
import { OrdersWorkspace } from "../screens/Orders/OrdersWorkspace";
import { Settings } from "../screens/Settings";
import { TeamPage } from "../screens/Workspace/TeamPage";
import { SubjectDetail, SubjectsList } from "../screens/Subjects";
import {
  NewTransaction,
  TransactionDetail,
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
      // New transaction takes the whole workspace: the deal form needs room
      // for its live summary beside the form.
      if (id === "new")
        return (
          <NewTransaction
            key={[
              route.query.get("draft"),
              route.query.get("order"),
              route.query.get("ledger"),
            ].join("|")}
          />
        );
      return (
        <RecordWorkspace
          base="/transactions"
          list={<TransactionsList />}
          detail={id ? <TransactionDetail key={id} id={id} /> : undefined}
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
    case "chat":
      return <Chat chatId={id ?? null} />;
    case "rates":
      return <Rates />;
    case "orders":
      return <OrdersWorkspace />;
    case "exports":
      return <Exports />;
    case "settings":
      return <Settings />;
    case "help":
      return <Help />;
    case "team":
      return <TeamPage />;
    default:
      return <Dashboard />;
  }
}
