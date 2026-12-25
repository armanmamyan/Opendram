import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Engine } from "../src/protocol/engine.ts";
import type { EngineResult } from "../src/protocol/ops.ts";

export async function tempDir(): Promise<string> {
  return mkdtemp(path.join(tmpdir(), "casp-vault-test-"));
}

export async function withVault<T>(
  fn: (ctx: { engine: Engine; dir: string; vaultPath: string }) => Promise<T>,
  opts: { seed?: boolean; packId?: string } = {},
): Promise<T> {
  const dir = await tempDir();
  const engine = new Engine({ actor: "test" });
  try {
    const created = unwrap(
      await engine.invoke("vault.create", {
        parentDir: dir,
        name: "Test",
        displayName: "Test Desk",
        locale: "en",
        // Most engine fixtures still exercise AM-2026 economics/rates/exports.
        // Pass packId: "GENERIC" (or omit via vault.create directly) for default-pack tests.
        packId: opts.packId ?? "AM-2026",
        installSeed: opts.seed ?? false,
      }),
    );
    return await fn({ engine, dir, vaultPath: created.path });
  } finally {
    await engine.close();
    await rm(dir, { recursive: true, force: true });
  }
}

export function unwrap<T>(res: EngineResult<T>): T {
  if (!res.ok)
    throw new Error(`${res.code} ${res.field ?? ""} ${res.detail ?? ""}`);
  return res.data;
}

export function expectFail<T>(res: EngineResult<T>, code: string): void {
  if (res.ok) throw new Error(`expected failure ${code}, got success`);
  if (res.code !== code)
    throw new Error(`expected ${code}, got ${res.code} (${res.detail ?? ""})`);
}

/** Manual KYC → approved, so the booking gate lets the subject trade. */
export async function approveKyc(engine: Engine, subjectId: string) {
  return unwrap(
    await engine.invoke("applicant.manual", {
      subjectId,
      kycStatus: "approved",
      amlStatus: "clear",
      docType: "passport",
      docCountry: "AM",
    }),
  );
}

export async function personAndWallets(
  engine: Engine,
  opts: { approved?: boolean } = {},
) {
  let person = unwrap(
    await engine.invoke("subject.upsert", {
      subject: {
        kind: "natural_person",
        displayName: "Test Person",
        firstName: "Test",
        lastName: "Person",
      },
    }),
  );
  if (opts.approved ?? true) {
    await approveKyc(engine, person.meta.id);
    person = unwrap(await engine.invoke("subject.get", { id: person.meta.id }));
  }
  const w1 = unwrap(
    await engine.invoke("wallet.upsert", {
      wallet: {
        chain: "bitcoin",
        address: "bc1qTESTWALLETONE000000000000000000000001",
        label: "w1",
      },
    }),
  );
  const w2 = unwrap(
    await engine.invoke("wallet.upsert", {
      wallet: {
        chain: "tron",
        address: "TTestWalletTwo0000000000000000002",
        label: "w2",
      },
    }),
  );
  return { person, w1, w2 };
}

export function txInput(over: Record<string, unknown>) {
  return {
    bookedAt: "2026-09-02T13:50:00+04:00",
    direction: "buy",
    kind: "otc",
    asset: "BTC",
    qty: "0.015",
    price: "42850.00",
    quoteCcy: "USD",
    settlement: "non_cash",
    onChain: true,
    txRef: "t-1",
    ...over,
  };
}

/** Daily CBA calculation rate, needed before a stablecoin/AMD deal posts. */
export async function recordRate(
  engine: Engine,
  asset = "USDC",
  date = "2026-09-02",
  rate = "408.00",
) {
  return unwrap(await engine.invoke("rates.record", { date, asset, rate }));
}
