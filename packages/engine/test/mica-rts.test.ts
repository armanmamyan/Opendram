import assert from "node:assert/strict";
import { test } from "node:test";
import ExcelJS from "exceljs";
import type { Engine } from "../src/protocol/engine.ts";
import { concatId } from "../src/exports/mica-client-id.ts";
import { rtsDateTime } from "../src/exports/mica-rts.ts";
import { approveKyc, txInput, unwrap, withVault } from "./helpers.ts";

const LEI = "5493001KJTIIGC8Y1R12";
const HASH = `0x${"ab".repeat(32)}`;
const HASH2 = `0x${"cd".repeat(32)}`;
const BOOKED = "2026-09-02T13:50:00+04:00";
const BOOKED_UTC = "2026-09-02T09:50:00.000000Z";
const alnum = (id: string) => id.replaceAll("-", "");

type Row = Record<string, string>;
type Export = {
  orders: Row[];
  txs: Row[];
  onChain: Row[];
  manifest: Record<string, string>;
  headers: Record<string, string[]>;
};

async function exportRows(engine: Engine, scope = {}): Promise<Export> {
  const { path } = unwrap(await engine.invoke("export.xlsx", { scope }));
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path);
  const headers: Record<string, string[]> = {};
  const read = (name: string): Row[] => {
    const ws = wb.getWorksheet(name)!;
    const heads = (ws.getRow(1).values as string[]).slice(1);
    headers[name] = heads;
    const out: Row[] = [];
    for (let r = 2; r <= ws.rowCount; r++)
      out.push(
        Object.fromEntries(
          heads.map((h, i) => [
            h,
            String(ws.getRow(r).getCell(i + 1).value ?? ""),
          ]),
        ),
      );
    return out;
  };
  const manifest: Record<string, string> = {};
  wb.getWorksheet("Manifest")!.eachRow((r) => {
    manifest[String(r.getCell(1).value ?? "")] = String(
      r.getCell(2).value ?? "",
    );
  });
  return {
    orders: read("Orders"),
    txs: read("Transactions"),
    onChain: read("On-chain"),
    manifest,
    headers,
  };
}

async function person(engine: Engine, over: Record<string, unknown> = {}) {
  const s = unwrap(
    await engine.invoke("subject.upsert", {
      subject: {
        kind: "natural_person",
        displayName: "Ada Lovelace",
        firstName: "Ada",
        lastName: "Lovelace",
        dob: "1980-12-10",
        nationality: "FR",
        residency: "FR",
        address: "1 Rue de Rivoli, Paris",
        docNumber: "P1234567",
        ...over,
      },
    } as never),
  );
  await approveKyc(engine, s.meta.id);
  return s.meta.id;
}

async function entity(engine: Engine, lei = LEI) {
  const s = unwrap(
    await engine.invoke("subject.upsert", {
      subject: {
        kind: "legal_entity",
        displayName: "Client GmbH",
        legalName: "Client GmbH",
        registrationNumber: "HRB1",
        nationality: "DE",
        dob: "2001-01-01",
        address: "Berlin",
        docNumber: "HRB1",
        extras: { lei },
      },
    }),
  );
  await approveKyc(engine, s.meta.id);
  return s.meta.id;
}

async function wallets(engine: Engine) {
  const mk = async (n: string, organization: boolean) =>
    unwrap(
      await engine.invoke("wallet.upsert", {
        wallet: {
          chain: "ethereum",
          address: `0x${n.repeat(40)}`,
          label: `w${n}`,
          organization,
        },
      }),
    ).meta;
  return { customer: await mk("1", false), desk: await mk("2", true) };
}

const eu = (fn: (engine: Engine) => Promise<void>) =>
  withVault(({ engine }) => fn(engine), { packId: "EU-MICA-2026" });

const post = async (engine: Engine, over: Record<string, unknown>) =>
  unwrap(
    await engine.invoke("tx.post", {
      tx: txInput({ quoteCcy: "EUR", onChain: false, txRef: "", ...over }),
    } as never),
  );

test("rtsDateTime is UTC with six fractional digits", () => {
  assert.equal(rtsDateTime(BOOKED), BOOKED_UTC);
  assert.equal(
    rtsDateTime("2026-01-01T00:30:00.1234567+01:00"),
    "2025-12-31T23:30:00.123456Z",
  );
  assert.equal(rtsDateTime("nonsense"), "");
});

test("CONCAT identifier: format, transliteration, prefixes, and refusals", () => {
  const p = (over: Record<string, unknown> = {}) =>
    concatId({
      nationality: "FR",
      dob: "1980-12-10",
      firstName: "Ada",
      lastName: "Lovelace",
      ...over,
    } as Parameters<typeof concatId>[0]);
  assert.equal(p(), "FR19801210ADA##LOVEL");
  assert.equal(
    p({ firstName: "Éloïse", lastName: "O'Brien" }),
    "FR19801210ELOISOBRIE",
  );
  assert.equal(p({ lastName: "van der Berg" }), "FR19801210ADA##BERG#");
  assert.equal(p({ lastName: "Le" }), "FR19801210ADA##LE###");
  assert.equal(p({ firstName: "Jean-Paul" }), "FR19801210JEANPLOVEL");
  assert.equal(p({ firstName: "Christine Anne" }), "FR19801210CHRISLOVEL");
  // Several short names: the rule does not settle JEAN# against JEANP.
  assert.equal(p({ firstName: "Jean Paul" }), "");
  for (const bad of [
    { nationality: "unknown" },
    { nationality: "ZZ" },
    { nationality: "XK" },
    { dob: null },
    { dob: "1980-02-31" },
    { firstName: "" },
    { lastName: " - " },
    { firstName: "Արման" },
    { firstName: "Андрей" },
    { lastName: "Strauß" },
    { lastName: "Łukasz" },
    // Annex II of 2017/590 has no CONCAT option for these.
    { nationality: "ES" },
    { nationality: "PL" },
  ])
    assert.equal(p(bad), "", JSON.stringify(bad));
});

test("Table 3 buy and sell: ids, names, capacity, classification and desk side", async () => {
  await eu(async (engine) => {
    const ada = await person(engine, { extras: { micaClientId: "FR123" } });
    const gmbh = await entity(engine);
    const buy = await post(engine, {
      primarySubjectId: ada,
      fee: "9.99",
      feeCcy: "EUR",
    });
    const sell = await post(engine, {
      primarySubjectId: gmbh,
      direction: "sell",
      asset: "ETH",
    });
    const { txs, headers, manifest } = await exportRows(engine);
    assert.equal(txs.length, 2);
    const b = txs.find((r) => r.internalTransactionId === buy.id)!;
    assert.equal(b.transactionStatus, "NEWT");
    assert.equal(b.transactionRecordNumber, alnum(buy.id));
    assert.match(b.transactionRecordNumber!, /^[A-Z0-9]{1,52}$/);
    assert.equal(b.buyerIdentificationCode, "FR123");
    assert.equal(b.buyerFirstNames, "Ada");
    assert.equal(b.buyerSurnames, "Lovelace");
    assert.equal(b.buyerDateOfBirth, "1980-12-10");
    assert.equal(b.internalBuyer, ada);
    assert.equal(b.sellerIdentificationCode, "");
    assert.equal(b.internalSeller, "DESK");
    assert.equal(b.tradingDateTime, BOOKED_UTC);
    assert.equal(b.quantity, "0.015");
    assert.equal(b.price, "42850.00");
    assert.equal(b.priceCurrency, "EUR");
    assert.equal(b.cryptoAssetFullName, "Bitcoin");
    assert.equal(b.internalAssetCode, "BTC");
    for (const blank of [
      "executingEntityIdentificationCode",
      "caspCoveredByRegulation20231114",
      "tradingCapacity",
      "quantityCurrency",
      "tradingPlatformForCryptoAsset",
      "cryptoAssetIdentificationCode",
      "cryptoAssetClassification",
    ])
      assert.equal(b[blank], "", blank);
    const s = txs.find((r) => r.internalTransactionId === sell.id)!;
    assert.equal(s.sellerIdentificationCode, LEI);
    assert.equal(s.sellerFirstNames, "");
    assert.equal(s.sellerDateOfBirth, "", "a company has no date of birth");
    assert.equal(s.internalBuyer, "DESK");
    // Internal columns come after every Annex column.
    for (const h of Object.values(headers).slice(0, 3)) {
      const first = h.findIndex((c) => c.startsWith("internal"));
      assert.ok(first > 0);
      assert.ok(h.slice(first).every((c) => c.startsWith("internal")));
    }
    // The manifest counts each blank column and says why.
    assert.match(
      manifest["GAP TRANSACTIONS.TRADINGCAPACITY"]!,
      /^Blank in 2 of 2 rows/,
    );
    assert.match(
      manifest["GAP TRANSACTIONS.SELLERIDENTIFICATIONCODE"]!,
      /^Blank in 1 of 2 rows.*LEI/,
    );
    assert.equal(manifest["GAP TRANSACTIONS.PRICE"], undefined);
    assert.match(manifest.MICA_RTS_COMPLETENESS!, /incomplete/i);
    assert.match(manifest.MICA_RTS_DISCLAIMER!, /Not a certified/);
  });
});

test("client ids: malformed LEI is blank, CONCAT is marked, unusable names are blank", async () => {
  await eu(async (engine) => {
    const bad = await entity(engine, "NOT-AN-LEI");
    const concat = await person(engine, { firstName: "Zoé" });
    const hy = await person(engine, { firstName: "Արման" });
    for (const id of [bad, concat, hy])
      await post(engine, { primarySubjectId: id });
    const { txs } = await exportRows(engine);
    const by = (id: string) => txs.find((r) => r.internalBuyer === id)!;
    assert.equal(by(bad).buyerIdentificationCode, "");
    assert.equal(by(bad).internalBuyerIdBasis, "blank: no valid LEI recorded");
    assert.equal(by(concat).buyerIdentificationCode, "FR19801210ZOE##LOVEL");
    assert.equal(by(concat).internalBuyerIdBasis, "CONCAT");
    assert.equal(by(hy).buyerIdentificationCode, "");
    assert.equal(by(hy).buyerFirstNames, "Արման");
  });
});

test("counterparty subject is used, even when the scope leaves it out", async () => {
  await eu(async (engine) => {
    const ada = await person(engine);
    const gmbh = await entity(engine);
    await post(engine, { primarySubjectId: ada, counterpartySubjectId: gmbh });
    const { txs } = await exportRows(engine, { subjectId: ada });
    assert.equal(txs[0]!.sellerIdentificationCode, LEI);
    assert.equal(txs[0]!.internalSeller, gmbh);
  });
});

test("internal liquidity buy: the desk buys and the seller is not recorded", async () => {
  await eu(async (engine) => {
    await post(engine, { kind: "internal" });
    const { txs } = await exportRows(engine);
    assert.equal(txs[0]!.internalBuyer, "DESK");
    assert.equal(txs[0]!.internalSeller, "NOT RECORDED");
  });
});

test("void is CANC with the original record number; adjustment is CANC + NEWT", async () => {
  await eu(async (engine) => {
    const ada = await person(engine);
    const a = await post(engine, { primarySubjectId: ada });
    const b = await post(engine, { primarySubjectId: ada, qty: "2" });
    const v = unwrap(
      await engine.invoke("tx.void", { id: a.id, reason: "typo" }),
    );
    const adj = unwrap(
      await engine.invoke("tx.adjust", {
        id: b.id,
        changes: { qty: "3" },
        reason: "qty",
      }),
    );
    const { txs, manifest } = await exportRows(engine);
    const brief = (id: string) =>
      txs
        .filter((r) => r.internalTransactionId === id)
        .map((r) => [
          r.transactionStatus,
          r.transactionRecordNumber,
          r.quantity,
          r.internalCancelledById,
        ])
        .sort();
    assert.deepEqual(brief(a.id), [
      ["CANC", alnum(a.id), "0.015", v.id],
      ["NEWT", alnum(a.id), "0.015", ""],
    ]);
    assert.deepEqual(brief(b.id), [
      ["CANC", alnum(b.id), "2", adj.id],
      ["NEWT", alnum(b.id), "2", ""],
    ]);
    assert.deepEqual(brief(adj.id), [["NEWT", alnum(adj.id), "3", ""]]);
    assert.equal(txs.length, 5);
    assert.match(
      manifest.MICA_RTS_TABLE3_COVERAGE!,
      /4 ledger rows.*5 records/,
    );

    // Picking only the original hides its cancellation, so say so.
    const only = await exportRows(engine, { txIds: [a.id] });
    assert.deepEqual(
      only.txs.map((r) => r.transactionStatus),
      ["NEWT"],
    );
    assert.match(
      only.manifest.MICA_RTS_TABLE3_COVERAGE!,
      /1 .*outside this scope/,
    );
  });
});

test("transfers and fees stay out of Table 3 and are counted", async () => {
  await eu(async (engine) => {
    const ada = await person(engine);
    const w = await wallets(engine);
    const base = { primarySubjectId: ada, kind: "transfer", price: null };
    const onchain = await post(engine, {
      ...base,
      direction: "transfer_in",
      onChain: true,
      txRef: HASH,
      fromWalletId: w.customer.id,
      toWalletId: w.desk.id,
      fee: "5",
      feeCcy: "EUR",
    });
    await post(engine, {
      ...base,
      direction: "transfer_out",
      fromWalletId: w.desk.id,
      toWalletId: w.customer.id,
      txRef: "internal-7",
    });
    const noHash = await post(engine, {
      primarySubjectId: ada,
      onChain: true,
      txRef: "t-1",
    });
    const { txs, onChain, manifest } = await exportRows(engine);
    assert.equal(txs.length, 1);
    const coverage = manifest.MICA_RTS_TABLE3_COVERAGE!;
    assert.match(coverage, /2 .*not in Table 3/);
    assert.match(coverage, /transfer_in: 1/);
    assert.match(coverage, /transfer_out: 1/);

    assert.equal(onChain.length, 2);
    const t = onChain.find((r) => r.internalTransactionId === onchain.id)!;
    assert.equal(t.transactionHash, HASH);
    assert.equal(t.from, w.customer.address);
    assert.equal(t.to, w.desk.address);
    assert.equal(t.walletAddresses, w.desk.address);
    assert.equal(t.transactionRecordNumber, "", "no Table 3 record to link to");
    for (const blank of [
      "smartContractAddresses",
      "timestamp",
      "quantityToCurrentTotalSupply",
      "tokenId",
      "networkFee",
      "feeLimit",
      "dataSize",
      "currency",
    ])
      assert.equal(t[blank], "", blank);
    const n = onChain.find((r) => r.internalTransactionId === noHash.id)!;
    assert.equal(n.transactionHash, "", "t-1 is not a chain hash");
    assert.equal(n.internalReference, "t-1");
    assert.equal(n.transactionRecordNumber, alnum(noHash.id));
    assert.match(manifest.MICA_RTS_TABLE4_COVERAGE!, /1 ledger rows?/);
  });
});

test("plain exchange is a sell leg and a buy leg sharing one component id", async () => {
  await eu(async (engine) => {
    const ada = await person(engine);
    const w = await wallets(engine);
    const x = await post(engine, {
      primarySubjectId: ada,
      direction: "exchange",
      asset: "BTC",
      qty: "1",
      price: "50000",
      assetOut: "ETH",
      qtyOut: "20",
      onChain: true,
      txRef: HASH,
      fromWalletId: w.customer.id,
      toWalletId: w.customer.id,
    });
    const { txs, onChain } = await exportRows(engine);
    const [give, get] = [...txs].sort((a, b) =>
      a.transactionRecordNumber!.localeCompare(b.transactionRecordNumber!),
    );
    assert.equal(txs.length, 2);
    assert.equal(give!.transactionRecordNumber, `${alnum(x.id)}G001`);
    assert.equal(give!.internalAssetCode, "BTC");
    assert.equal(give!.internalSeller, ada);
    assert.equal(give!.internalBuyer, "DESK");
    assert.equal(give!.price, "50000");
    assert.equal(get!.transactionRecordNumber, `${alnum(x.id)}R001`);
    assert.equal(get!.internalAssetCode, "ETH");
    assert.equal(get!.quantity, "20");
    assert.equal(get!.internalBuyer, ada);
    assert.equal(
      get!.price,
      "",
      "the ledger has no price for the second asset",
    );
    assert.equal(get!.priceCurrency, "");
    for (const r of txs) assert.equal(r.complexTradeComponentId, alnum(x.id));
    // One hash, two assets: nothing says which leg it belongs to.
    assert.equal(onChain.length, 1);
    assert.equal(onChain[0]!.transactionHash, HASH);
    assert.equal(onChain[0]!.transactionRecordNumber, "");
    assert.equal(onChain[0]!.to, "");
  });
});

test("deal exchange reports each movement with its own rate, wallet and hash", async () => {
  await eu(async (engine) => {
    const ada = await person(engine);
    const w = await wallets(engine);
    const x = unwrap(
      await engine.invoke("tx.post", {
        tx: {
          bookedAt: BOOKED,
          primarySubjectId: ada,
          deal: {
            version: 1,
            type: "exchange",
            valuationCcy: "EUR",
            operator: { id: "test", name: "Op" },
            gives: [
              {
                id: "g1",
                asset: "BTC",
                network: "bitcoin",
                qty: "1",
                rate: "50000",
                sourceWalletId: w.customer.id,
                destination: { kind: "company_wallet", walletId: w.desk.id },
                transferRef: HASH,
              },
            ],
            receives: [
              {
                id: "r1",
                asset: "ETH",
                network: "ethereum",
                qty: "20",
                rate: "2000",
                destination: {
                  kind: "customer_wallet",
                  walletId: w.customer.id,
                },
              },
              {
                id: "r2",
                asset: "SOL",
                network: "solana",
                qty: "100",
                rate: "90",
                destination: { kind: "customer_wallet", address: "SoLaddr" },
              },
            ],
            charges: { exchangeCommissionMinor: 1000 },
            fiat: { method: "bank_transfer", sourceOfFunds: "salary" },
          },
        },
      } as never),
    );
    unwrap(
      await engine.invoke("tx.settlement.update", {
        txId: x.id,
        movementId: "r1",
        status: "settled",
        transferRef: HASH2,
      } as never),
    );
    const { txs, onChain } = await exportRows(engine);
    const rec = (s: string) => `${alnum(x.id)}${s}`;
    assert.deepEqual(
      txs.map((r) => [r.transactionRecordNumber, r.internalAssetCode, r.price]),
      [
        [rec("G001"), "BTC", "50000"],
        [rec("R001"), "ETH", "2000"],
        [rec("R002"), "SOL", "90"],
      ],
    );
    assert.deepEqual(
      onChain.map((r) => [
        r.transactionRecordNumber,
        r.transactionHash,
        r.from,
        r.to,
      ]),
      [
        [rec("G001"), HASH, w.customer.address, w.desk.address],
        [rec("R001"), HASH2, "", w.customer.address],
      ],
    );
  });
});

test("Table 2: open, cancelled, exchange, edited and non-trade orders", async () => {
  await eu(async (engine) => {
    const ada = await person(engine, { residency: "DE" });
    const gmbh = await entity(engine);
    const create = async (over: Record<string, unknown>) =>
      unwrap(
        await engine.invoke("order.create", {
          subjectId: ada,
          side: "buy",
          asset: "BTC",
          qty: "2",
          quoteCcy: "EUR",
          quotedRate: "50000",
          ...over,
        } as never),
      ).meta;
    const open = await create({});
    const cancelled = await create({
      side: "sell",
      subjectId: gmbh,
      quotedRate: null,
    });
    unwrap(
      await engine.invoke("order.transition", {
        id: cancelled.id,
        status: "cancelled",
      }),
    );
    const edited = await create({});
    unwrap(await engine.invoke("order.update", { id: edited.id, qty: "5" }));
    const swap = await create({
      side: "exchange",
      asset: undefined,
      qty: undefined,
      quotedRate: null,
      gives: [{ asset: "BTC", qty: "1", quotedRate: "50000" }],
      receives: [{ asset: "ETH", qty: "20", quotedRate: "2500" }],
    });
    await create({ side: "transfer_in" });
    const { orders, manifest } = await exportRows(engine);
    const by = (id: string) => orders.filter((r) => r.internalOrderId === id);

    const o = by(open.id)[0]!;
    assert.equal(o.clientIdentificationCode, "FR19801210ADA##LOVEL");
    assert.equal(o.internalClientId, ada);
    assert.equal(o.orderIdentificationCode, alnum(open.id));
    assert.equal(o.newOrderOrCancellation, "NEWO");
    assert.match(o.dateAndTime!, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/);
    assert.equal(o.buySellIndicator, "BUYI");
    assert.equal(o.orderStatus, "ACTI");
    assert.equal(o.price, "50000");
    assert.equal(o.priceNotation, "MONE");
    assert.equal(o.quantityNotation, "UNIT");
    assert.equal(o.initialQuantity, "2");
    assert.equal(o.remainingQuantity, "2");
    assert.equal(o.tradedQuantity, "0");
    assert.equal(o.countryOfResidence, "DE");
    assert.equal(o.tradingCapacity, "");
    assert.equal(o.cryptoAssetIdentificationCode, "");

    const c = by(cancelled.id)[0]!;
    assert.equal(c.clientIdentificationCode, LEI);
    assert.equal(c.buySellIndicator, "SELL");
    assert.equal(c.orderStatus, "INAC");
    assert.equal(c.newOrderOrCancellation, "NEWO");
    assert.equal(c.internalOrderStatus, "cancelled");
    assert.equal(c.price, "");
    assert.equal(c.priceCurrency, "");
    assert.equal(c.priceNotation, "");
    assert.equal(c.initialQuantity, "2", "a status step is not an edit");
    assert.equal(c.remainingQuantity, "0");
    assert.equal(c.countryOfResidence, "NOAP");

    const e = by(edited.id)[0]!;
    assert.equal(e.initialQuantity, "", "the quantity at entry is not kept");
    assert.equal(e.internalQuantity, "5");

    assert.deepEqual(
      by(swap.id).map((r) => [
        r.orderIdentificationCode,
        r.buySellIndicator,
        r.internalAssetCode,
      ]),
      [
        [`${alnum(swap.id)}G001`, "SELL", "BTC"],
        [`${alnum(swap.id)}R001`, "BUYI", "ETH"],
      ],
    );
    assert.equal(orders.length, 5);
    assert.match(manifest.MICA_RTS_TABLE2_COVERAGE!, /transfer_in: 1/);
  });
});

test("Table 2: a booked order is unsettled until fulfilled, then fully traded", async () => {
  await eu(async (engine) => {
    const ada = await person(engine);
    const { id } = unwrap(
      await engine.invoke("order.create", {
        subjectId: ada,
        side: "sell",
        asset: "BTC",
        qty: "1",
        quoteCcy: "EUR",
        quotedRate: "50000",
      }),
    ).meta;
    unwrap(await engine.invoke("order.transition", { id, status: "funded" }));
    const tx = await post(engine, {
      primarySubjectId: ada,
      direction: "sell",
      qty: "1",
      price: "50000",
      orderId: id,
      orderRole: "fulfil",
    });
    const booked = (await exportRows(engine)).orders[0]!;
    assert.equal(booked.orderStatus, "ACTI");
    assert.equal(booked.initialQuantity, "1");
    assert.equal(booked.remainingQuantity, "");
    assert.equal(booked.tradedQuantity, "");
    unwrap(
      await engine.invoke("kyt.record", {
        txId: tx.id,
        factor: "Verified",
        severity: "low",
        decision: "allow",
      }),
    );
    unwrap(
      await engine.invoke("order.transition", {
        id,
        status: "fulfilled",
        fulfilmentTxId: tx.id,
      }),
    );
    const done = (await exportRows(engine)).orders[0]!;
    assert.equal(done.orderStatus, "INAC");
    assert.equal(done.initialQuantity, "1");
    assert.equal(done.remainingQuantity, "0");
    assert.equal(done.tradedQuantity, "1");
    assert.equal(done.internalFulfilmentTxId, tx.id);
    unwrap(await engine.invoke("tx.void", { id: tx.id, reason: "error" }));
    const voided = (await exportRows(engine)).orders[0]!;
    assert.equal(voided.tradedQuantity, "", "the trade was voided");
  });
});
