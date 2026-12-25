import {
  DEFAULT_STABLECOINS,
  RATE_SOURCES,
  rateEntrySchema,
  rateInputSchema,
  type RateEntry,
  type RateSource,
} from "../schema/index.ts";
import {
  packRateRequiredQuoteCcys,
  packReferenceQuoteCcy,
  packReferenceRateSource,
} from "../schema/pack.ts";
import { EngineError } from "../protocol/errors.ts";
import { newId } from "./ids.ts";
import { appendJsonl } from "./jsonl.ts";
import { mul } from "./money.ts";
import { rateKey } from "./state.ts";
import { validate } from "./validate.ts";
import type { Vault } from "./vault.ts";

/**
 * Regulators do not publish stablecoin rates, so the desk enters the day's
 * reference rate (quote currency per unit) by hand. Weekends and holidays
 * reuse the last business day, up to this many days back.
 */
export const RATE_MAX_STALE_DAYS = 7;

function asRateSource(source: string): RateSource {
  return (RATE_SOURCES as readonly string[]).includes(source)
    ? (source as RateSource)
    : "manual";
}

export interface RateLookup {
  entry: RateEntry | null;
  /** True when the entry is from an earlier day than the one asked for. */
  stale: boolean;
  /** Whole days between the entry and the requested date. */
  ageDays: number | null;
}

export interface RatesToday {
  date: string;
  stablecoins: string[];
  entries: Record<string, RateEntry | null>;
  missing: string[];
}

export function stablecoins(vault: Vault): string[] {
  const out: string[] = [];
  for (const a of vault.state.assets.crypto) {
    const flagged =
      a.stablecoin ??
      (DEFAULT_STABLECOINS as readonly string[]).includes(a.code.toUpperCase());
    if (flagged) out.push(a.code.toUpperCase());
  }
  return out;
}

export function isStablecoin(vault: Vault, code: string): boolean {
  return stablecoins(vault).includes(code.toUpperCase());
}

/** Rates quoted in the active pack's reference currency. */
export function listRates(
  vault: Vault,
  q: { from?: string; to?: string; asset?: string } = {},
): RateEntry[] {
  const asset = q.asset?.toUpperCase();
  const quote = packReferenceQuoteCcy(vault.state.pack);
  return [...vault.state.rates.values()]
    .filter(
      (r) =>
        r.quote.toUpperCase() === quote &&
        (!asset || r.asset === asset) &&
        (!q.from || r.date >= q.from) &&
        (!q.to || r.date <= q.to),
    )
    .sort(
      (a, b) => b.date.localeCompare(a.date) || a.asset.localeCompare(b.asset),
    );
}

/**
 * The rate for `date`, or the latest earlier one within RATE_MAX_STALE_DAYS,
 * in the active pack's reference currency.
 */
export function lookupRate(
  vault: Vault,
  date: string,
  asset: string,
): RateLookup {
  const quote = packReferenceQuoteCcy(vault.state.pack);
  const exact = vault.state.rates.get(rateKey(date, asset, quote));
  if (exact) return { entry: exact, stale: false, ageDays: 0 };
  let best: RateEntry | null = null;
  const code = asset.toUpperCase();
  for (const r of vault.state.rates.values()) {
    if (r.asset !== code || r.quote.toUpperCase() !== quote || r.date > date)
      continue;
    if (!best || r.date > best.date) best = r;
  }
  if (!best) return { entry: null, stale: false, ageDays: null };
  const ageDays = daysBetween(best.date, date);
  if (ageDays > RATE_MAX_STALE_DAYS)
    return { entry: null, stale: false, ageDays };
  return { entry: best, stale: true, ageDays };
}

export function ratesToday(vault: Vault): RatesToday {
  const date = vault.now().slice(0, 10);
  const quote = packReferenceQuoteCcy(vault.state.pack);
  const coins = stablecoins(vault);
  const entries: Record<string, RateEntry | null> = {};
  const missing: string[] = [];
  for (const c of coins) {
    const hit = vault.state.rates.get(rateKey(date, c, quote)) ?? null;
    entries[c] = hit;
    if (!hit) missing.push(c);
  }
  return { date, stablecoins: coins, entries, missing };
}

export async function recordRate(
  vault: Vault,
  raw: unknown,
): Promise<RateEntry> {
  vault.assertWritable();
  const input = validate(rateInputSchema, raw);
  const asset = input.asset.trim().toUpperCase();
  if (!isStablecoin(vault, asset))
    throw new EngineError("VALIDATION", {
      field: "asset",
      detail: `${asset} is not marked as a stablecoin in config/assets.yaml`,
    });
  const pack = vault.state.pack;
  const quote = packReferenceQuoteCcy(pack);
  const previous =
    vault.state.rates.get(rateKey(input.date, asset, quote)) ?? null;
  const row = rateEntrySchema.parse({
    id: newId("rate"),
    date: input.date,
    asset,
    quote,
    rate: input.rate,
    source: asRateSource(packReferenceRateSource(pack)),
    note: input.note ?? "",
    removed: false,
    enteredBy: vault.actor,
    at: vault.now(),
  });
  await appendJsonl(vault.paths.ratesJsonl, row);
  vault.state.rates.set(rateKey(row.date, row.asset, row.quote), row);
  await vault.audit("rate.recorded", "rate", row.id, {
    date: row.date,
    asset: row.asset,
    rate: row.rate,
    before: previous?.rate ?? null,
  });
  return row;
}

export async function removeRate(
  vault: Vault,
  q: { date: string; asset: string },
): Promise<{ removed: boolean }> {
  vault.assertWritable();
  const key = rateKey(q.date, q.asset, packReferenceQuoteCcy(vault.state.pack));
  const existing = vault.state.rates.get(key);
  if (!existing) return { removed: false };
  const row = rateEntrySchema.parse({
    ...existing,
    id: newId("rate"),
    removed: true,
    enteredBy: vault.actor,
    at: vault.now(),
  });
  await appendJsonl(vault.paths.ratesJsonl, row);
  vault.state.rates.delete(key);
  await vault.audit("rate.removed", "rate", existing.id, {
    date: existing.date,
    asset: existing.asset,
  });
  return { removed: true };
}

/** Slice of a transaction the rate rules read and fill before hashing. */
export interface RateRuleInput {
  direction: string;
  asset: string;
  qty: string;
  quoteCcy: string;
  bookedAt: string;
  price: string | null;
  notionalQuote: string | null;
  calcRateNum?: string | null;
  calcRateDate?: string | null;
  calcRateId?: string | null;
  txRateNum?: string | null;
  fxFrom?: string | null;
  fxTo?: string | null;
  fxRateNum?: string | null;
}

const RATE_REQUIRED_DIRECTIONS = new Set(["buy", "sell"]);

/**
 * Stablecoin rows get the pack reference rate snapshotted from rates/ so the
 * posted row is self-contained. A stablecoin buy/sell quoted in a currency
 * listed under `rules.referenceRate.requiredForQuoteCcys` also needs the
 * actual transaction rate; it doubles as the unit price.
 */
export function applyRateRules(vault: Vault, tx: RateRuleInput): void {
  if (!isStablecoin(vault, tx.asset)) return;
  const date = tx.bookedAt.slice(0, 10);
  const { entry } = lookupRate(vault, date, tx.asset);
  const requiredQuotes = packRateRequiredQuoteCcys(vault.state.pack);
  const quoteDeal =
    requiredQuotes.includes(tx.quoteCcy.toUpperCase()) &&
    RATE_REQUIRED_DIRECTIONS.has(tx.direction);
  const quoteCcy = packReferenceQuoteCcy(vault.state.pack);

  if (entry) {
    tx.calcRateNum = entry.rate;
    tx.calcRateDate = entry.date;
    tx.calcRateId = entry.id;
  } else {
    // Keys stay off the hashed row rather than being null.
    delete tx.calcRateNum;
    delete tx.calcRateDate;
    delete tx.calcRateId;
    if (quoteDeal)
      throw new EngineError("RATE_MISSING", {
        field: "calcRateNum",
        detail: `${tx.asset.toUpperCase()} ${date}`,
      });
  }

  if (!quoteDeal) {
    if (!tx.txRateNum) delete tx.txRateNum;
    return;
  }
  if (!tx.txRateNum && tx.price) tx.txRateNum = tx.price;
  if (!tx.txRateNum && tx.fxRateNum && isQuotePair(tx, tx.asset, quoteCcy))
    tx.txRateNum = tx.fxRateNum;
  if (!tx.txRateNum) throw new EngineError("REQUIRED", { field: "txRateNum" });
  if (!tx.price) tx.price = tx.txRateNum;
  if (!tx.notionalQuote) tx.notionalQuote = mul(tx.qty, tx.price);
}

/** A quoteCcy ↔ asset FX leg states the same number as the deal rate. */
function isQuotePair(
  tx: RateRuleInput,
  asset: string,
  quoteCcy: string,
): boolean {
  const pair = [tx.fxFrom?.toUpperCase(), tx.fxTo?.toUpperCase()];
  return pair.includes(quoteCcy) && pair.includes(asset.toUpperCase());
}

function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}
