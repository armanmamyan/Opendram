import type { OrderListItem as Row, Locale } from "@apollo/engine";
export const tabs = [
  "active",
  "mine",
  "unassigned",
  "attention",
  "ready",
  "completed",
  "all",
] as const;
export type Tab = (typeof tabs)[number];
export const filters = [
  "operator",
  "risk",
  "asset",
  "network",
  "kyc",
  "kyt",
  "from",
  "to",
  "stage",
] as const;

export function inTab(o: Row, tab: Tab, me: string) {
  const active =
    !["completed", "cancelled", "posted"].includes(o.stage) || o.attention;
  switch (tab) {
    case "active":
      return active;
    case "mine":
      return active && o.operatorId === me;
    case "unassigned":
      return active && !o.operatorId && !o.closedAt && !o.seed;
    case "attention":
      return o.attention;
    case "ready":
      return o.stage === "ready";
    case "completed":
      return o.stage === "completed";
    case "all":
      return true;
  }
}
export function matchOrder(o: Row, q: URLSearchParams) {
  const search = q.get("q")?.trim().toLocaleLowerCase();
  if (
    search &&
    ![
      o.subjectName,
      o.id,
      "#" + o.localNo,
      o.asset,
      o.network,
      o.txId,
      ...[...o.terms.gives, ...o.terms.receives].map((r) => r.asset),
      ...o.terms.services.map((svc) => svc.name),
    ].some((v) => v?.toLocaleLowerCase().includes(search))
  )
    return false;
  return filters.every((key) => {
    const value = q.get(key);
    if (!value) return true;
    if (key === "from") return o.openedAt.slice(0, 10) >= value;
    if (key === "to") return o.openedAt.slice(0, 10) <= value;
    return (key === "operator" ? o.operatorId : o[key]) === value;
  });
}
export function elapsed(iso: string, locale: Locale, now: number) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(iso)) / 60000));
  const relative = new Intl.RelativeTimeFormat(locale, {
    style: "short",
    numeric: "auto",
  });
  if (!minutes) return relative.format(0, "second");
  if (minutes < 60) return relative.format(-minutes, "minute");
  if (minutes < 1440) return relative.format(-Math.floor(minutes / 60), "hour");
  return relative.format(-Math.floor(minutes / 1440), "day");
}
export function nextAction(o: Row) {
  const detail = "/orders/" + o.id;
  const subject = "/subjects/" + o.subjectId;
  const kyt = "/transactions/" + o.txId + "?tab=kyt";
  if (o.cases.length && o.stage !== "cancelled")
    return ["orders.openCase", "/cases/" + o.cases[0]!.id] as const;
  if (o.stage === "kyc" || (o.stage === "blocked" && o.kyc === "rejected"))
    return ["orders.checkKyc", subject + "?tab=overview"] as const;
  if (o.stage === "blocked" && o.risk === "prohibited")
    return ["orders.risk", subject + "?tab=risk"] as const;
  // A deal's failed movement is corrected on the order itself.
  if (o.stage === "blocked" && o.settlementProgress?.failed)
    return ["orders.settleMovements", detail] as const;
  if (o.stage === "blocked" && o.settlement === "failed")
    return ["common.open", "/transactions/" + o.txId] as const;
  if (o.txId && (o.stage === "review" || o.kyt === "block" || o.kyt === "hold"))
    return ["orders.checkKyt", kyt] as const;
  if (o.stage === "blocked") return ["common.open", subject] as const;
  if (o.standalone && !o.closedAt && !o.seed)
    return ["orders.assign", detail] as const;
  if (o.draftId && (o.stage === "processing" || o.stage === "liquidity"))
    return [
      "tx.detail.editDraft",
      "/transactions/new?draft=" + o.draftId,
    ] as const;
  if (o.stage === "processing")
    return [
      "orders.action.deliver",
      "/transactions/new?order=" +
        o.id +
        "&orderRole=fulfil&subject=" +
        o.subjectId,
    ] as const;
  if (o.stage === "liquidity")
    return [
      "orders.source",
      "/transactions/new?order=" + o.id + "&orderRole=sourcing",
    ] as const;
  if (o.stage === "ready" && o.openMovements > 0)
    return ["orders.settleMovements", detail] as const;
  if (o.stage === "ready")
    return ["orders.settle", detail + "?open=settle"] as const;
  if (o.stage === "payment")
    return ["orders.paid", detail + "?open=paid"] as const;
  if (o.stage === "new")
    return ["orders.quote", detail + "?open=quote"] as const;
  return ["common.open", detail] as const;
}
