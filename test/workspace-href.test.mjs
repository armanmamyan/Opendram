import assert from "node:assert/strict";
import { test } from "node:test";
import {
  carryWorkspaceQuery,
  listHref,
} from "../src/renderer/src/lib/workspace-href.ts";

const q = (s = "") => new URLSearchParams(s);
const cur = (path, search = "") => ({ path, query: q(search) });

test("keeps view=full when opening another record", () => {
  assert.equal(
    carryWorkspaceQuery("/subjects/b", cur("/subjects/a", "view=full")),
    "/subjects/b?view=full",
  );
  assert.equal(
    carryWorkspaceQuery("/wallets/w1", cur("/subjects/a", "view=full")),
    "/wallets/w1?view=full",
  );
  assert.equal(
    carryWorkspaceQuery(
      "/transactions/new?draft=d1",
      cur("/transactions/t1", "view=full"),
    ),
    "/transactions/new?draft=d1&view=full",
  );
  assert.equal(
    carryWorkspaceQuery(
      "/subjects/a?tab=files",
      cur("/subjects/a", "view=full"),
    ),
    "/subjects/a?tab=files&view=full",
  );
});

test("does not force full-screen onto lists or other screens", () => {
  assert.equal(
    carryWorkspaceQuery("/subjects", cur("/subjects/a", "view=full")),
    "/subjects",
  );
  assert.equal(
    carryWorkspaceQuery("/settings", cur("/subjects/a", "view=full")),
    "/settings",
  );
  assert.equal(
    carryWorkspaceQuery("/subjects/b", cur("/subjects/a")),
    "/subjects/b",
  );
  assert.equal(
    carryWorkspaceQuery(
      "/subjects/b?view=full",
      cur("/subjects/a", "view=full"),
    ),
    "/subjects/b?view=full",
  );
});

test("keeps transaction list filters when opening a row", () => {
  assert.equal(
    carryWorkspaceQuery(
      "/transactions/t1",
      cur("/transactions", "subject=s1&open=first"),
    ),
    "/transactions/t1?subject=s1",
  );
  assert.equal(
    carryWorkspaceQuery("/transactions", cur("/transactions", "subject=s1")),
    "/transactions",
  );
  assert.equal(
    carryWorkspaceQuery("/subjects/s1", cur("/transactions", "subject=s1")),
    "/subjects/s1",
  );
});

test("close inspector keeps list filters and drops chrome", () => {
  assert.equal(
    listHref("/transactions", q("subject=s1&view=full&tab=files")),
    "/transactions?subject=s1",
  );
  assert.equal(listHref("/subjects", q("view=full")), "/subjects");
});

test("orders keep filters while opening and closing the settlement confirmation", () => {
  const current = cur(
    "/orders",
    "queue=ready&q=BTC&operator=member&network=bitcoin",
  );
  const detail = carryWorkspaceQuery("/orders/o1?open=settle", current);
  assert.equal(
    detail,
    "/orders/o1?open=settle&queue=ready&q=BTC&operator=member&network=bitcoin",
  );
  assert.equal(
    listHref("/orders", q(detail.split("?")[1])),
    "/orders?queue=ready&q=BTC&operator=member&network=bitcoin",
  );
  assert.equal(
    carryWorkspaceQuery("/transactions/t1?tab=kyt", current),
    "/transactions/t1?tab=kyt",
  );
});
