import {
  SCHEMA_VERSION,
  type CaseRecordMeta,
  type Subject,
  type SubjectTxLink,
  type SubjectWalletLink,
  type Transaction,
  type Wallet,
  type WalletTxLink,
} from "../schema/index.ts";
import { GENESIS_HASH, hashRecord } from "../vault/canonical.ts";
import { mul } from "../vault/money.ts";
import { nowIso } from "../vault/time.ts";

import { SEED_IDS, seedUlid } from "../schema/seed-ids.ts";
export { SEED_IDS, seedUlid };

export interface SeedDesk {
  subjects: { meta: Subject; body: string }[];
  wallets: { meta: Wallet; body: string }[];
  cases: { meta: CaseRecordMeta; body: string }[];
  transactions: Transaction[];
  subjectWallets: SubjectWalletLink[];
  subjectTxs: SubjectTxLink[];
  walletTxs: WalletTxLink[];
}

/** Builds the desk relative to "now" so the dashboard shows activity this month. */
export function buildSeedDesk(timezone: string, actor = "seed"): SeedDesk {
  const now = new Date();
  const at = (daysAgo: number, hour = 11) => {
    const d = new Date(now);
    d.setDate(d.getDate() - daysAgo);
    d.setHours(hour, 15, 0, 0);
    return nowIso(timezone, d);
  };
  const created = at(70, 9);
  const common = {
    schemaVersion: SCHEMA_VERSION,
    seed: true,
    createdAt: created,
    updatedAt: created,
    updatedBy: actor,
    rev: 1,
  } as const;

  const subjects: SeedDesk["subjects"] = [
    {
      meta: {
        ...common,
        id: SEED_IDS.personA,
        localNo: 1,
        kind: "natural_person",
        status: "active",
        risk: "medium",
        residency: "AM",
        kycLevel: "standard",
        kycStatus: "approved",
        currentApplicantId: null,
        kycOverridden: false,
        verifiedAt: at(65, 14),
        expiresAt: "2028-01-31",
        displayName: "Դավիթ Օրինակյան",
        legalName: "",
        firstName: "Դավիթ",
        lastName: "Օրինակյան",
        patronymic: "Գևորգի",
        dob: "1990-04-12",
        nationality: "AM",
        docType: "passport",
        docNumber: "AN0000001",
        docCountry: "AM",
        docExpires: "2029-06-30",
        email: "davit@example.com",
        phone: "+374 00 000001",
        address: "Երևան, Օրինակ փողոց 1 (sample)",
        taxId: "",
        registrationNumber: "",
        notesTitle: "",
        deletedAt: null,
      },
      body: `# Դավիթ Օրինակյան (sample)\n\n## Source of funds\n\nSalary from an IT company in Yerevan; occasional BTC purchases for savings. **This is demo data.**\n\n## Notes\n\n- Standard KYC completed. Passport copy and selfie on file.\n- Two wallets: a hardware wallet (BTC) and an exchange deposit address (USDT/TRON).\n`,
    },
    {
      meta: {
        ...common,
        id: SEED_IDS.entity,
        localNo: 2,
        kind: "legal_entity",
        status: "active",
        risk: "low",
        residency: "AM",
        kycLevel: "enhanced",
        kycStatus: "pending",
        currentApplicantId: null,
        kycOverridden: false,
        verifiedAt: null,
        expiresAt: null,
        displayName: "«Օրինակ Թրեյդ» ՍՊԸ",
        legalName: "Example Trade LLC",
        firstName: "",
        lastName: "",
        patronymic: "",
        dob: null,
        nationality: "AM",
        docType: "registration",
        docNumber: "286.110.000000",
        docCountry: "AM",
        docExpires: null,
        email: "office@example.com",
        phone: "+374 00 000002",
        address: "Երևան, Օրինակ փողոց 2 (sample)",
        taxId: "00000002",
        registrationNumber: "286.110.000000",
        notesTitle: "",
        deletedAt: null,
      },
      body: `# Example Trade LLC (sample)\n\n## Beneficial owners\n\nLink controlling persons as subjects with role \`beneficial_owner\` rather than typing them here.\n\n## Notes\n\n- Charter and state-registry extract requested. **Demo data.**\n`,
    },
    {
      meta: {
        ...common,
        id: SEED_IDS.draftPerson,
        localNo: 3,
        kind: "natural_person",
        status: "draft",
        risk: "medium",
        residency: "unknown",
        kycLevel: "standard",
        kycStatus: "not_started",
        currentApplicantId: null,
        kycOverridden: false,
        verifiedAt: null,
        expiresAt: null,
        displayName: "Անի Նմուշյան",
        legalName: "",
        firstName: "Անի",
        lastName: "Նմուշյան",
        patronymic: "",
        dob: null,
        nationality: "AM",
        docType: "id_card",
        docNumber: "",
        docCountry: "AM",
        docExpires: null,
        email: "",
        phone: "+374 00 000003",
        address: "",
        taxId: "",
        registrationNumber: "",
        notesTitle: "",
        deletedAt: null,
      },
      body: `# Անի Նմուշյան (sample)\n\nWalked in for a small OTC purchase; trade booked, KYC to be backfilled. **Demo data.**\n`,
    },
  ];

  const walletMeta = (
    id: string,
    localNo: number,
    chain: Wallet["chain"],
    address: string,
    label: string,
    risk: Wallet["risk"] = "medium",
  ): Wallet => ({
    ...common,
    id,
    localNo,
    chain,
    network: "mainnet",
    address,
    addressNormalized:
      chain === "ethereum" || address.startsWith("bc1")
        ? address.toLowerCase()
        : null,
    addressType: "unknown",
    label,
    status: "active",
    risk,
    organization: false,
    screening: { lastAt: null, result: "unscreened", vendor: null },
  });
  const wallets: SeedDesk["wallets"] = [
    {
      meta: walletMeta(
        SEED_IDS.walletA1,
        1,
        "bitcoin",
        "bc1qsampledesk000000000000000000000000aram1",
        "Davit · hardware BTC",
      ),
      body: "",
    },
    {
      meta: walletMeta(
        SEED_IDS.walletA2,
        2,
        "tron",
        "TSampleDeskDavit000000000000000002",
        "Davit · USDT deposit",
      ),
      body: "",
    },
    {
      meta: walletMeta(
        SEED_IDS.walletEntity,
        3,
        "ethereum",
        "0xSAMPLEDESK00000000000000000000000trade03",
        "Example Trade · treasury",
        "low",
      ),
      body: "",
    },
    {
      meta: walletMeta(
        SEED_IDS.walletOrphan,
        4,
        "bitcoin",
        "bc1qsampledesk00000000000000000000000orphan4",
        "",
        "high",
      ),
      body: "Seen as counterparty in two trades; owner not yet identified. **Demo data.**\n",
    },
  ];

  const cases: SeedDesk["cases"] = [
    {
      meta: {
        ...common,
        id: SEED_IDS.caseOrphan,
        localNo: 1,
        title: "Unlinked wallet needs owner",
        kind: "orphan_wallet",
        status: "open",
        subjectId: null,
        walletId: SEED_IDS.walletOrphan,
        txId: null,
        openedAt: at(3, 10),
        resolvedAt: null,
      },
      body: `Wallet #4 received funds from two of our trades but is not attached to any subject.\n\nUse **Cross-check → Fix** to attach it. **Demo data.**\n`,
    },
  ];

  // Eight transactions. Two share wallet #1 (buy + transfer_out), two share subject #2.
  const txSpec: Array<{
    n: number;
    daysAgo: number;
    direction: Transaction["direction"];
    kind: Transaction["kind"];
    asset: string;
    qty: string;
    price: string | null;
    quoteCcy: string;
    settlement: Transaction["settlement"];
    onChain: boolean;
    from: string | null;
    to: string | null;
    subject: string | null;
    counterparty?: string | null;
    note: string;
    txRef: string;
    feeType?: Transaction["feeType"];
    feeAsset?: string;
    feeAmountMinor?: number;
    feeDecimals?: number;
    feeSide?: Transaction["feeSide"];
    vatApplicable?: boolean;
    vatRateBps?: number;
    vatAmountMinor?: number;
  }> = [
    {
      n: 1,
      daysAgo: 60,
      direction: "buy",
      kind: "otc",
      asset: "BTC",
      qty: "0.01500",
      price: "42850.00",
      quoteCcy: "USD",
      settlement: "non_cash",
      onChain: true,
      from: null,
      to: SEED_IDS.walletA1,
      subject: SEED_IDS.personA,
      note: "First BTC purchase (sample)",
      txRef: "sample-btc-0001",
    },
    {
      n: 2,
      daysAgo: 45,
      direction: "transfer_out",
      kind: "transfer",
      asset: "BTC",
      qty: "0.00500",
      price: "44100.00",
      quoteCcy: "USD",
      settlement: "none",
      onChain: true,
      from: SEED_IDS.walletA1,
      to: SEED_IDS.walletOrphan,
      subject: SEED_IDS.personA,
      note: "Sent to an external wallet (sample)",
      txRef: "sample-btc-0002",
    },
    {
      n: 3,
      daysAgo: 40,
      direction: "buy",
      kind: "otc",
      asset: "USDT",
      qty: "2500.000000",
      price: "1.00",
      quoteCcy: "USD",
      settlement: "non_cash",
      onChain: true,
      from: null,
      to: SEED_IDS.walletA2,
      subject: SEED_IDS.personA,
      note: "USDT top-up (sample)",
      txRef: "sample-trx-0003",
    },
    {
      n: 4,
      daysAgo: 30,
      direction: "sell",
      kind: "otc",
      asset: "ETH",
      qty: "1.250000",
      price: "2310.00",
      quoteCcy: "USD",
      settlement: "non_cash",
      onChain: true,
      from: SEED_IDS.walletEntity,
      to: null,
      subject: SEED_IDS.entity,
      note: "Treasury ETH sale (sample)",
      txRef: "sample-eth-0004",
    },
    {
      n: 5,
      daysAgo: 20,
      direction: "buy",
      kind: "otc",
      asset: "ETH",
      qty: "0.800000",
      price: "2280.00",
      quoteCcy: "USD",
      settlement: "non_cash",
      onChain: true,
      from: null,
      to: SEED_IDS.walletEntity,
      subject: SEED_IDS.entity,
      note: "Treasury ETH buy-back (sample)",
      txRef: "sample-eth-0005",
    },
    {
      n: 6,
      daysAgo: 12,
      direction: "buy",
      kind: "otc",
      asset: "USDT",
      qty: "300.000000",
      price: "395.50",
      quoteCcy: "AMD",
      settlement: "cash",
      onChain: false,
      from: null,
      to: null,
      subject: SEED_IDS.draftPerson,
      note: "Walk-in cash purchase under AMD 300k; KYC pending (sample)",
      txRef: "",
    },
    {
      n: 7,
      daysAgo: 5,
      direction: "transfer_in",
      kind: "transfer",
      asset: "BTC",
      qty: "0.00200",
      price: "45500.00",
      quoteCcy: "USD",
      settlement: "none",
      onChain: true,
      from: SEED_IDS.walletOrphan,
      to: SEED_IDS.walletA1,
      subject: SEED_IDS.personA,
      note: "Returned from the external wallet (sample)",
      txRef: "sample-btc-0007",
    },
    {
      n: 8,
      daysAgo: 1,
      direction: "fee",
      kind: "internal",
      asset: "AMD",
      qty: "0",
      price: null,
      quoteCcy: "AMD",
      settlement: "none",
      onChain: false,
      from: null,
      to: null,
      subject: null,
      note: "Monthly custody fee accrual (internal, sample)",
      txRef: "",
      feeType: "custody" as const,
      feeAsset: "AMD",
      feeAmountMinor: 1_500_000,
      feeDecimals: 2,
      feeSide: "charged_to_customer" as const,
      vatApplicable: true,
      vatRateBps: 2000,
      vatAmountMinor: 300_000,
    },
  ];

  const transactions: Transaction[] = [];
  let prev = GENESIS_HASH;
  for (const t of txSpec) {
    const booked = at(t.daysAgo, 13);
    const unhashed = {
      id: `TX-${seedUlid("TXN", t.n)}`,
      schemaVersion: SCHEMA_VERSION,
      localNo: t.n,
      status: "posted" as const,
      bookedAt: booked,
      valueAt: booked,
      direction: t.direction,
      kind: t.kind,
      asset: t.asset,
      assetOut: null,
      qty: t.qty,
      qtyOut: null,
      price: t.price,
      quoteCcy: t.quoteCcy,
      notionalQuote: t.price ? mul(t.qty, t.price) : null,
      fee: null,
      feeCcy: null,
      ...(t.feeType
        ? {
            feeType: t.feeType,
            feeAsset: t.feeAsset,
            feeAmountMinor: t.feeAmountMinor,
            feeDecimals: t.feeDecimals,
            feeSide: t.feeSide,
            vatApplicable: t.vatApplicable,
            vatRateBps: t.vatRateBps,
            vatAmountMinor: t.vatAmountMinor,
          }
        : {}),
      settlement: t.settlement,
      venue: t.kind === "internal" ? "unknown" : ("otc_desk" as const),
      onChain: t.onChain,
      txRef: t.txRef,
      fromWalletId: t.from,
      toWalletId: t.to,
      primarySubjectId: t.subject,
      counterpartySubjectId: t.counterparty ?? null,
      note: t.note,
      replacesId: null,
      seed: true,
      createdAt: booked,
      updatedAt: booked,
      updatedBy: actor,
      rev: 1,
      prevHash: prev,
    };
    const hash = hashRecord(unhashed);
    const row: Transaction = { ...unhashed, hash } as Transaction;
    transactions.push(row);
    prev = hash;
  }

  let linkNo = 0;
  const linkId = () => `LNK-${seedUlid("NKS", ++linkNo)}`;
  const subjectWallets: SubjectWalletLink[] = [
    {
      id: linkId(),
      rev: 1,
      removed: false,
      seed: true,
      subjectId: SEED_IDS.personA,
      walletId: SEED_IDS.walletA1,
      role: "owner",
      shared: false,
      from: "2026-06-01",
      to: null,
    },
    {
      id: linkId(),
      rev: 1,
      removed: false,
      seed: true,
      subjectId: SEED_IDS.personA,
      walletId: SEED_IDS.walletA2,
      role: "owner",
      shared: false,
      from: "2026-06-15",
      to: null,
    },
    {
      id: linkId(),
      rev: 1,
      removed: false,
      seed: true,
      subjectId: SEED_IDS.entity,
      walletId: SEED_IDS.walletEntity,
      role: "controller",
      shared: false,
      from: "2026-05-20",
      to: null,
    },
  ];
  const subjectTxs: SubjectTxLink[] = [];
  const walletTxs: WalletTxLink[] = [];
  for (const tx of transactions) {
    if (tx.primarySubjectId)
      subjectTxs.push({
        id: linkId(),
        rev: 1,
        removed: false,
        seed: true,
        subjectId: tx.primarySubjectId,
        txId: tx.id,
        role: "customer",
      });
    if (tx.fromWalletId)
      walletTxs.push({
        id: linkId(),
        rev: 1,
        removed: false,
        seed: true,
        walletId: tx.fromWalletId,
        txId: tx.id,
        side: "from",
      });
    if (tx.toWalletId)
      walletTxs.push({
        id: linkId(),
        rev: 1,
        removed: false,
        seed: true,
        walletId: tx.toWalletId,
        txId: tx.id,
        side: "to",
      });
  }

  return {
    subjects,
    wallets,
    cases,
    transactions,
    subjectWallets,
    subjectTxs,
    walletTxs,
  };
}

/**
 * Two deal drafts that show who the Operator is: the vault's local account
 * when it has one, otherwise empty so the form fills in the typed guest name.
 * One posts as is (approved customer); the walk-in waits for KYC.
 */
export function buildSeedDrafts(
  timezone: string,
  operator: { id: string | null; name: string },
): Record<string, unknown>[] {
  const now = new Date();
  const today = (hour: number) => {
    const d = new Date(now);
    d.setHours(hour, 0, 0, 0);
    return nowIso(timezone, d);
  };
  return [
    {
      id: SEED_IDS.draftDealBuy,
      bookedAt: today(10),
      kind: "otc",
      primarySubjectId: SEED_IDS.personA,
      note: "BTC top-up ready to post (sample)",
      deal: {
        version: 1,
        type: "buy",
        valuationCcy: "USD",
        operator,
        receives: [
          {
            id: "seed-r1",
            asset: "BTC",
            network: "bitcoin",
            qty: "0.004",
            rate: "61250",
            destination: {
              kind: "customer_wallet",
              walletId: SEED_IDS.walletA1,
            },
          },
        ],
        charges: { companyCommission: { mode: "percent", input: "1" } },
        fiat: { method: "bank_transfer", sourceOfFunds: "salary" },
        customerComment:
          "Sample draft: post it to see the operator on the receipt.",
      },
    },
    {
      id: SEED_IDS.draftDealWalkIn,
      bookedAt: today(12),
      kind: "otc",
      primarySubjectId: SEED_IDS.draftPerson,
      note: "Walk-in BTC purchase for cash, waiting for KYC (sample)",
      deal: {
        version: 1,
        type: "buy",
        valuationCcy: "AMD",
        operator,
        receives: [
          {
            id: "seed-r1",
            asset: "BTC",
            network: "bitcoin",
            qty: "0.0015",
            rate: "24000000",
            destination: {
              kind: "customer_wallet",
              address: "bc1qsampledesk0000000000000000000000nare3",
            },
          },
        ],
        fiat: { method: "cash_desk", sourceOfFunds: "savings" },
        customerComment: "Sample draft: finish KYC before posting.",
      },
    },
  ];
}
