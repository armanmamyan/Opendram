/**
 * What "New record" (sidebar button and the record.new shortcut) creates on
 * the current page. One table so the button and the shortcut never disagree.
 */
export function createTarget(
  head: string | undefined,
): { path: string; label: string } | null {
  switch (head) {
    case "subjects":
      return { path: "/subjects?new=1", label: "subjects.new" };
    case "wallets":
      return { path: "/wallets?new=1", label: "wallets.new" };
    case "cases":
      return { path: "/cases?new=1", label: "cases.new" };
    case "orders":
      return { path: "/orders?new=1", label: "orders.new" };
    case undefined:
    case "transactions":
      return { path: "/transactions/new", label: "tx.new" };
    default:
      return null;
  }
}
