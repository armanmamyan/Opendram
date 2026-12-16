# Hosted mapping — `casp-vault/1` ↔ `apollo-be`

This is the **single** vocabulary document for how a local vault maps onto the
hosted CASP Compliance OS schema. Phase E (sync) must use these names and no
others. If a concept is missing here, add it here first.

| Vault (`casp-vault/1`)                                                               | Hosted (`apollo-be`)                                                                        | Note                                                                                                   |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `tx.status: adjustment` + `tx.replacesId`                                            | `regulatory_transactions.supersedes_id` + `transaction_corrections`                         | Same idea: a correction is a new row pointing at the row it replaces. The original is never rewritten. |
| `tx.status: void` + `tx.replacesId`                                                  | `transaction_corrections` with a reversing successor                                        | Void = reversing line, original stays.                                                                 |
| Subject `kind: natural_person`                                                       | Customer `customer_type: natural`                                                           |                                                                                                        |
| Subject `kind: legal_entity`                                                         | Customer `customer_type: legal` (and `individual_entrepreneur`, tagged in the subject body) |                                                                                                        |
| Subject `kycStatus`, `kycLevel`, `risk`                                              | `compliance_states.kyc_status`, `compliance_states.risk_level`                              |                                                                                                        |
| Subject `residency`, `nationality`, `taxId`                                          | `regulatory_profiles.residency_status`, `jurisdiction_code`; CARF fields                    | Optional; never blocks posting.                                                                        |
| Subject files `id_front \| id_back \| selfie \| address \| sof \| contract \| other` | `identity_evidence_references.storage_mode = CASP_VAULT` + `artifact_ref`                   | Hosted stores **references only**; the local vault stores bytes on disk under `subjects/SUB-…/files/`. |
| Wallet `address` (as typed) + `addressNormalized`                                    | `wallets.address_norm`                                                                      | Never mutate user input; normalisation is a separate field.                                            |
| Wallet `chain` + `network`                                                           | `wallets.chain_id`, `wallet_references.network`                                             |                                                                                                        |
| `tx.direction` + `tx.kind`                                                           | `regulatory_transactions.transaction_type` + `service_type`                                 |                                                                                                        |
| `tx.settlement: cash \| non_cash \| mixed \| none`                                   | `settlement_method` + `cash_indicator`                                                      | `cash` and `mixed` → `cash_indicator = true`.                                                          |
| `tx.bookedAt` (Asia/Yerevan offset)                                                  | `executed_at` + derived `reporting_period` (YYYY-MM)                                        |                                                                                                        |
| `tx.qty`, `tx.price`, `tx.notionalQuote`, `tx.quoteCcy`                              | `asset_legs`, `price_or_rate`, `total_volume`, `currency_iso`                               | Decimal strings on both sides.                                                                         |
| `tx.txRef`                                                                           | `transaction_identifier`                                                                    |                                                                                                        |
| `tx.fromWalletId` / `tx.toWalletId`                                                  | `blockchain_settlement_links`                                                               |                                                                                                        |
| `links/subject-wallets.jsonl`                                                        | `wallets.customer_id` (1:N today)                                                           | The vault allows N:M with `shared: true`; hosted flattens to the `owner` link.                         |
| `cases/CASE-….md`                                                                    | `cases` (`source_kind: MANUAL`)                                                             |                                                                                                        |
| `audit/events.jsonl`                                                                 | `audit_events`                                                                              | Both append-only.                                                                                      |
| `vault.yaml.vaultId`                                                                 | `vault_links.vault_id`                                                                      | Heartbeat only in v1; `linked` stays `false`.                                                          |
| `seed: true` on any row                                                              | —                                                                                           | **Never** upserted to Postgres. Every hosted payload builder must filter `seed: true`.                 |
| `subject.extras.*` / `tx.extras.*`                                                   | —                                                                                           | Local-only until mapped here. Desktop jurisdiction packs must not require new Postgres columns.        |

## Rules

1. Vault wins offline. Postgres never becomes the only copy of a ledger row.
2. `replacesId` / `supersedes_id` are the same idea; do not invent a third name.
3. Seed rows are excluded from every hosted payload.
4. Money is a decimal string everywhere. No floats cross this boundary.
5. This document maps kernel keys only. Pack labels, visibility and required flags never change key names.
