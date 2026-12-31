import { z } from "zod";
import {
  ADDRESS_TYPES,
  CHAINS,
  RISK_LEVELS,
  SCHEMA_VERSION,
  SCREENING_RESULTS,
  SCREENING_VENDORS,
  WALLET_STATUSES,
} from "./enums.ts";
import { idSchema, isoDateTime, revision } from "./primitives.ts";

/** Frontmatter of wallets/WAL-….md */
export const walletSchema = z.object({
  id: idSchema("wallet"),
  schemaVersion: z.literal(SCHEMA_VERSION),
  localNo: z.number().int().min(1),
  chain: z.enum(CHAINS),
  network: z.string().min(1),
  /** Stored trimmed, never checksum-mutated. */
  address: z.string().min(1),
  /** Optional lower/checksum form for matching only. */
  addressNormalized: z.string().nullable(),
  addressType: z.enum(ADDRESS_TYPES),
  label: z.string(),
  status: z.enum(WALLET_STATUSES),
  risk: z.enum(RISK_LEVELS),
  /**
   * True for the organization's own wallets (treasury, desk, settlement).
   * Customer wallets are tied to a customer through links/subject-wallets.
   */
  organization: z.boolean(),
  screening: z.object({
    lastAt: isoDateTime.nullable(),
    result: z.enum(SCREENING_RESULTS),
    vendor: z.enum(SCREENING_VENDORS).nullable(),
  }),
  seed: z.boolean(),
  /** Pack custom fields (Travel Rule / counterparty data); optional, no schema bump. */
  extras: z.record(z.unknown()).optional(),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
  updatedBy: z.string(),
  rev: revision,
});
export type Wallet = z.infer<typeof walletSchema>;

export interface WalletRecord {
  meta: Wallet;
  body: string;
}

export const walletInputSchema = walletSchema
  .omit({
    id: true,
    schemaVersion: true,
    localNo: true,
    addressNormalized: true,
    seed: true,
    createdAt: true,
    updatedAt: true,
    updatedBy: true,
    rev: true,
  })
  .partial()
  .extend({
    id: idSchema("wallet").optional(),
    chain: z.enum(CHAINS),
    address: z.string().min(1),
    body: z.string().optional(),
  });
export type WalletInput = z.infer<typeof walletInputSchema>;
