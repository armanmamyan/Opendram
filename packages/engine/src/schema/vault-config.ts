import { z } from "zod";
import { LOCALES, VAULT_FORMAT } from "./enums.ts";
import { isoDateTime } from "./primitives.ts";

/** vault.yaml */
export const vaultConfigSchema = z.object({
  format: z.literal(VAULT_FORMAT),
  /** Integer; the engine refuses to write when this is newer than it knows. */
  schemaVersion: z.number().int().min(1),
  vaultId: z.string().min(1),
  createdAt: isoDateTime,
  locale: z.enum(LOCALES),
  timezone: z.string().min(1),
  pack: z
    .object({
      id: z.string().min(1),
      version: z.number().int().min(1),
      overridesPath: z.literal("config/fields.yaml"),
      name: z.string().min(1).optional(),
      jurisdiction: z.string().min(1).optional(),
    })
    .default({
      id: "AM-2026",
      version: 1,
      overridesPath: "config/fields.yaml",
    }),
  org: z.object({
    displayName: z.string().min(1),
    legalName: z.string(),
  }),
  seed: z.object({
    installed: z.boolean(),
    removable: z.boolean(),
  }),
  hosted: z.object({
    linked: z.boolean(),
    orgId: z.string().nullable(),
  }),
  tour: z.object({
    completed: z.boolean(),
  }),
  interest: z
    .object({
      upgrade: z.boolean(),
    })
    .default({ upgrade: false }),
  /** Short local numbers shown in the UI. ULIDs stay the real ids. */
  counters: z.object({
    subject: z.number().int().min(0),
    wallet: z.number().int().min(0),
    tx: z.number().int().min(0),
    case: z.number().int().min(0),
    order: z.number().int().min(0).default(0),
  }),
});
export type VaultConfig = z.infer<typeof vaultConfigSchema>;

/** config/org.yaml */
export const orgConfigSchema = z.object({
  displayName: z.string().min(1),
  legalName: z.string(),
  timezone: z.string().min(1),
});
export type OrgConfig = z.infer<typeof orgConfigSchema>;

/** config/naming.yaml — user labels, one map per key. */
export const namingSchema = z.object({
  subject: z.string(),
  subjects: z.string(),
  wallet: z.string(),
  wallets: z.string(),
  transaction: z.string(),
  transactions: z.string(),
  case: z.string(),
  cases: z.string(),
  kyc: z.string(),
});
export type Naming = z.infer<typeof namingSchema>;

/** config/assets.yaml */
export const assetsConfigSchema = z.object({
  crypto: z.array(
    z.object({
      code: z.string().min(1),
      name: z.string(),
      decimals: z.number().int().min(0),
      /** Gets a daily CBA calculation rate on the Rates screen. */
      stablecoin: z.boolean().optional(),
      /** Networks suggested in the transaction form. */
      networks: z.array(z.string().min(1)).optional(),
    }),
  ),
  fiat: z.array(z.object({ code: z.string().length(3), name: z.string() })),
});
export type AssetsConfig = z.infer<typeof assetsConfigSchema>;

export const DEFAULT_NAMING: Record<(typeof LOCALES)[number], Naming> = {
  hy: {
    subject: "Հաճախորդ",
    subjects: "Հաճախորդներ",
    wallet: "Դրամապանակ",
    wallets: "Դրամապանակներ",
    transaction: "Գործարք",
    transactions: "Գործարքներ",
    case: "Դեպք",
    cases: "Դեպքեր",
    kyc: "KYC",
  },
  ru: {
    subject: "Клиент",
    subjects: "Клиенты",
    wallet: "Кошелёк",
    wallets: "Кошельки",
    transaction: "Сделка",
    transactions: "Сделки",
    case: "Кейс",
    cases: "Кейсы",
    kyc: "KYC",
  },
  en: {
    subject: "Subject",
    subjects: "Subjects",
    wallet: "Wallet",
    wallets: "Wallets",
    transaction: "Transaction",
    transactions: "Transactions",
    case: "Case",
    cases: "Cases",
    kyc: "KYC",
  },
};

export const DEFAULT_ASSETS: AssetsConfig = {
  crypto: [
    { code: "BTC", name: "Bitcoin", decimals: 8, networks: ["bitcoin"] },
    { code: "ETH", name: "Ether", decimals: 18, networks: ["ethereum"] },
    {
      code: "USDT",
      name: "Tether USD",
      decimals: 6,
      stablecoin: true,
      networks: ["tron", "ethereum", "ton", "solana"],
    },
    {
      code: "USDC",
      name: "USD Coin",
      decimals: 6,
      stablecoin: true,
      networks: ["ethereum", "solana", "base", "polygon"],
    },
    { code: "TRX", name: "TRON", decimals: 6, networks: ["tron"] },
    { code: "SOL", name: "Solana", decimals: 9, networks: ["solana"] },
  ],
  fiat: [
    { code: "AMD", name: "Armenian dram" },
    { code: "USD", name: "US dollar" },
    { code: "EUR", name: "Euro" },
    { code: "RUB", name: "Russian ruble" },
  ],
};
