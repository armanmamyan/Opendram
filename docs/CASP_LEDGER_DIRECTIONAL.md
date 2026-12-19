# CASP Ledger — Directional Spec (CASP POV)

Status: canonical  
Scope: what a CASP stores in the free local ledger  
Not in scope: hosted billing, your SaaS admin, provider master accounts

This file is the single direction of travel.  
If UI, API, webhook, or export disagrees with this file, this file wins.

---

## 0. Rules that do not move

1. The CASP is the data controller. This ledger is _their_ books.
2. Store decisions + references. Do not store passport images / selfies by default.
3. Provider raw JSON is an attachment, never the row shape.
4. Every mutation writes one `ledger_entries` row first. Tables below are projections.
5. IDs are ULIDs (`01J…`). Never auto-increment in anything you might export to CBA.
6. Timestamps are UTC ISO-8601 with milliseconds: `2026-09-22T18:15:03.441Z`.
7. Money is integer **minor units** + `currency` + `decimals`. Never float.
8. Chain fields: `chain` = CAIP-2 (`eip155:8453`, `solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`).  
   Address fields stay lowercase for EVM, raw base58 for Solana.
9. Country = ISO 3166-1 alpha-3 (`ARM`, `GEO`, `USA`).
10. Secrets never live in ledger rows. Provider keys live in `secrets_vault` (separate file / OS keychain). Ledger only stores `provider_connection_id`.
11. Jurisdiction differences (Armenia/CBA labels, required fields, export columns) live in a **vault pack**, not in extra columns. Extra local fields go to `jurisdiction_fields` JSON.

---

## 1. ID and naming

| Kind                 | Key                                       | Format                                   |
| -------------------- | ----------------------------------------- | ---------------------------------------- |
| Primary key          | `id`                                      | ULID                                     |
| Foreign key          | `<entity>_id`                             | ULID of that entity                      |
| External provider id | `provider_ref`                            | string, provider’s applicant / case id   |
| CASP’s own user id   | `external_user_id`                        | string the CASP already uses             |
| Hash                 | `payload_hash`, `entry_hash`, `prev_hash` | `sha256:<hex>`                           |
| Enum                 | `*_status`, `*_type`                      | `snake_case` strings from this file only |

Projection tables use the same key names as the event payload. Do not invent `userId` vs `user_id`.

---

## 2. Source of truth: `ledger_entries`

Append-only. Never UPDATE. Never DELETE. Corrections = a new compensating entry.

```
ledger_entries
──────────────
id                    ulid          PK
seq                   int           monotonic per CASP install, starts at 1
entry_type            text          see §3
occurred_at           timestamptz   when the real-world event happened
recorded_at           timestamptz   when this row was written
actor_type            text          staff | system | provider | cba | customer
actor_id              text          staff_id / "sumsub" / "cba" / customer_id / "system"
customer_id           ulid?         denormalized pointer if the event is about a customer
related_id            ulid?         applicant_id / tx_id / cba_request_id / wallet_id
related_type          text?         customer | applicant | wallet | transaction | cba_request | alert
provider              text?         sumsub | elliptic | trm | manual | none
provider_ref          text?         applicant id / screening id at provider
payload               jsonb         exact shape per entry_type (§4)
payload_hash          text          sha256 of canonical JSON(payload)
prev_hash             text          entry_hash of seq-1, or sha256:genesis
entry_hash            text          sha256(seq|entry_type|occurred_at|payload_hash|prev_hash)
schema_version        int           currently 1
```

Canonical JSON for `payload_hash`: UTF-8, sorted keys, no whitespace, no `undefined`.

`entry_hash` string to hash:

```
{seq}|{entry_type}|{occurred_at}|{payload_hash}|{prev_hash}
```

---

## 3. `entry_type` catalog

```
casp.profile_set
staff.created
staff.disabled

provider.connected
provider.disabled
provider.webhook_received
provider.fetch_requested

customer.created
customer.updated
customer.restricted
customer.closed

applicant.created
applicant.link_issued
applicant.status_changed
applicant.fetched
applicant.manual_override

wallet.linked
wallet.unlinked
wallet.screened

tx.recorded
tx.status_changed
tx.screened

alert.opened
alert.updated
alert.closed

cba.request_received
cba.request_fulfilled
cba.request_rejected
cba.request_expired

export.generated
```

Unknown types are invalid. Add a type here before writing code that emits it.

---

## 4. Payload shapes (exact keys)

All payloads may also include:

```
jurisdiction_fields   object    pack-defined extras (see §12)
note                  string?   free text, staff-visible
```

### 4.1 `casp.profile_set`

```
legal_name            string
trade_name            string?
license_no            string?
jurisdiction          string      ISO-3 of license, e.g. ARM
cba_casp_code         string?     code CBA uses to address this CASP
contact_email         string
vault_pack_id         string      e.g. "am-cba-v1"
```

### 4.2 `provider.connected` / `provider.disabled`

```
provider_connection_id  ulid
provider                string    sumsub | elliptic | trm | complycube | didit | manual
mode                    string    byok
display_name            string    "Prod Sumsub"
scopes                  string[]  applicant_create | applicant_read | webhook | wallet_screen | tx_screen
secret_ref              string    pointer into secrets_vault, NOT the key
webhook_url             string?
```

### 4.3 `customer.created` / `customer.updated`

```
customer_id           ulid
external_user_id      string      CASP’s own id (email, account no, uuid)
customer_type         string      individual | company
status                string      prospect | active | restricted | closed
email                 string?
phone_e164            string?     +374…
legal_name            string?     full name or company name
first_name            string?
last_name             string?
dob                   string?     YYYY-MM-DD
nationality           string?     ISO-3
residency             string?     ISO-3
company_reg_no        string?
risk_rating           string      low | medium | high | prohibited
risk_score            int?        0–100
```

Do not put document numbers, tax IDs, or address lines on the customer row if the vault pack marks them `kyc_only`. Default pack: PII that came from KYC stays on the applicant snapshot.

### 4.4 `applicant.created`

```
applicant_id          ulid
customer_id           ulid
provider_connection_id ulid
provider              string
provider_ref          string      Sumsub applicantId
external_user_id      string
level_name            string      Sumsub level name, e.g. "basic-kyc"
flow                  string      link | sdk | api | manual
```

### 4.5 `applicant.link_issued`

```
applicant_id          ulid
customer_id           ulid
link_url              string      short-lived KYC URL
link_expires_at       timestamptz
token_ttl_sec         int
```

`link_url` may be stored. Access tokens used to mint it are not stored.

### 4.6 `applicant.status_changed` / `applicant.fetched`

```
applicant_id          ulid
customer_id           ulid
provider              string
provider_ref          string
source                string      webhook | fetch | manual
review_status         string      init | pending | queued | completed | on_hold
review_answer         string      green | red | retry | null
review_reject_type    string?     FINAL | RETRY | null
kyc_status            string      see §5
aml_status            string      clear | hit | review | unknown
liveness_status       string      pass | fail | skipped | unknown
doc_type              string?     passport | id_card | residence_permit | driver_license | other
doc_country           string?     ISO-3
doc_valid_until       string?     YYYY-MM-DD
name_on_doc           string?
dob_on_doc            string?     YYYY-MM-DD
inspection_id         string?     Sumsub inspectionId
raw_attachment_id     ulid?       pointer to attachments.raw, optional
```

Normalized `kyc_status` is what the rest of the app reads. Never branch on Sumsub’s raw `reviewResult.reviewAnswer` outside the adapter.

### 4.7 `applicant.manual_override`

```
applicant_id          ulid
customer_id           ulid
from_kyc_status       string
to_kyc_status         string
reason_code           string      staff_review | cba_instruction | data_fix | other
reason_text           string
```

### 4.8 `wallet.linked` / `wallet.unlinked`

```
wallet_id             ulid
customer_id           ulid
chain                 string      CAIP-2
address               string
label                 string?     "hot", "user-deposit"
ownership             string      custodial | non_custodial | unknown
source                string      declared | derived | imported
```

### 4.9 `wallet.screened`

```
wallet_id             ulid
customer_id           ulid
provider_connection_id ulid?
provider              string      elliptic | trm | merkle | crystal | manual
provider_ref          string?
chain                 string
address               string
risk_level            string      low | medium | high | severe
risk_score            int?        provider score, keep original scale in provider_score
provider_score        number?
categories            string[]    sanctions | mixer | darknet | scam | gambling | other
screened_at           timestamptz
raw_attachment_id     ulid?
```

### 4.10 `tx.recorded`

This is the customized ledger row the CASP actually runs on.

```
tx_id                 ulid
customer_id           ulid
applicant_id          ulid?
direction             string      in | out | internal
tx_type               string      deposit | withdrawal | trade | transfer | fee | adjustment | other
status                string      see §5
asset_type            string      crypto | fiat
asset                 string      USDC | BTC | AMD | EUR | GEL
chain                 string?     required if asset_type=crypto
amount_minor          int         integer minor units of the booked customer asset
decimals              int         2 for AMD/EUR, 6 for USDC, 8 for BTC
amount_display        string      derived only, "12.50" — optional cache
provided_asset        string?     how the CASP was paid
provided_amount_minor int?
provided_decimals     int?
provided_rail         string?     bank_transfer | cash_desk | card | crypto_in | stablecoin | other
provided_rail_ref     string?     payment id / receipt / card auth — never a PAN or full IBAN
disbursed_asset       string?
disbursed_amount_minor int?
disbursed_decimals    int?
disbursed_rail        string?     onchain | internal_ledger | bank_transfer | other
fx_from               string?
fx_to                 string?
fx_rate_num           string?     decimal string, never a float
fx_rate_at            timestamptz?
fx_source             string?     bank | casp_desk | oracle | other
source_of_funds       string?     salary | business | savings | crypto_sale | third_party | unknown
fee_type              string?     spread | commission | custody | withdrawal | network | fx | other
fee_asset             string?
fee_amount_minor      int?        0 is a real zero-fee booking
fee_decimals          int?
fee_side              string?     charged_to_customer | paid_by_casp | included_in_spread
fee_included_in_provided bool?
vat_applicable        bool?
vat_rate_bps          int?        2000 = 20.00%
vat_amount_minor      int?        in fee_asset
fee_quote_id          string?
our_wallet_id         ulid?
our_address           string?
counterparty_type     string      customer | vasp | unknown_wallet | bank | other
counterparty_name     string?
counterparty_casp_code string?    if known VASP
counterparty_wallet_id ulid?
counterparty_address  string?
counterparty_chain    string?
txid                  string?     on-chain hash or bank ref
txid_index            int?
occurred_at           timestamptz
booked_at             timestamptz
travel_rule_required  bool
travel_rule_status    string      not_required | pending | sent | received | failed
originator_ref        string?     travel-rule packet id
beneficiary_ref       string?
```

### 4.11 `tx.status_changed`

```
tx_id                 ulid
from_status           string
to_status             string
reason_code           string?
```

### 4.12 `tx.screened`

```
tx_id                 ulid
customer_id           ulid
provider              string
provider_ref          string?
risk_level            string      low | medium | high | severe
risk_score            int?
categories            string[]
decision              string      allow | hold | block
raw_attachment_id     ulid?
```

### 4.13 `alert.opened` / `updated` / `closed`

```
alert_id              ulid
customer_id           ulid?
tx_id                 ulid?
wallet_id             ulid?
applicant_id          ulid?
alert_type            string      aml_hit | kyt_hit | sanctions | travel_rule | structuring | other
severity              string      low | medium | high | critical
status                string      open | investigating | filed | closed_false_positive | closed_confirmed
assigned_staff_id     ulid?
reason_text           string?
```

### 4.14 `cba.request_received`

```
cba_request_id        ulid
cba_ref               string      CBA’s own request number
request_type          string      customer_kyc | customer_txs | wallet | period_dump | other
customer_id           ulid?
external_user_id      string?
period_from           string?     YYYY-MM-DD
period_to             string?     YYYY-MM-DD
due_at                timestamptz?
payload_asked         object      raw CBA filter, stored as received
```

### 4.15 `cba.request_fulfilled` / `rejected` / `expired`

```
cba_request_id        ulid
cba_ref               string
decision              string      fulfilled | rejected | expired
export_id             ulid?       if fulfilled
reject_code           string?     not_found | not_authorized | incomplete | other
reject_text           string?
```

### 4.16 `export.generated`

```
export_id             ulid
cba_request_id        ulid?
format                string      json | csv
scope                 string      customer | period | request
entry_seq_from        int
entry_seq_to          int
file_sha256           text
row_count             int
```

---

## 5. Status enums (locked)

### `kyc_status`

```
not_started
link_issued
pending
need_docs
approved
rejected
expired
overridden
```

Map Sumsub → this enum in the adapter only:

| Sumsub reviewStatus / answer | kyc_status  |
| ---------------------------- | ----------- |
| init                         | not_started |
| pending / queued             | pending     |
| completed + GREEN            | approved    |
| completed + RED + RETRY      | need_docs   |
| completed + RED + FINAL      | rejected    |
| onHold                       | pending     |

### `tx.status`

```
draft
pending
screening
held
booked
settled
failed
reversed
canceled
```

### `customer.status`

```
prospect
active
restricted
closed
```

### `aml_status`

```
unknown
clear
review
hit
```

---

## 6. Projection tables (what the app queries)

These are rebuilt from `ledger_entries`. Same key names.  
`updated_at` is the `recorded_at` of the last entry that touched the row.

### `customers`

```
id                    = customer_id
external_user_id
customer_type
status
email
phone_e164
legal_name
first_name
last_name
dob
nationality
residency
company_reg_no
risk_rating
risk_score
current_applicant_id  ulid?     latest applicant
current_kyc_status    text
created_at
updated_at
```

Unique: `external_user_id`

### `applicants`

```
id                    = applicant_id
customer_id
provider_connection_id
provider
provider_ref
external_user_id
level_name
flow
kyc_status
review_status
review_answer
aml_status
liveness_status
doc_type
doc_country
doc_valid_until
name_on_doc
dob_on_doc
inspection_id
last_link_url         text?
last_link_expires_at
raw_attachment_id
created_at
updated_at
```

Unique: `(provider, provider_ref)`

### `wallets`

```
id                    = wallet_id
customer_id
chain
address
label
ownership
source
last_risk_level
last_screened_at
status                linked | unlinked
created_at
updated_at
```

Unique: `(chain, address, customer_id)`

### `transactions`

```
id                    = tx_id
customer_id
applicant_id
direction
tx_type
status
asset_type
asset
chain
amount_minor
decimals
fee_minor
fee_asset
provided_asset
provided_amount_minor
provided_rail
fee_type
fee_amount_minor
vat_amount_minor
our_wallet_id
our_address
counterparty_type
counterparty_name
counterparty_casp_code
counterparty_wallet_id
counterparty_address
counterparty_chain
txid
txid_index
travel_rule_required
travel_rule_status
occurred_at
booked_at
last_risk_level
created_at
updated_at
```

Unique if `txid` present: `(chain, txid, txid_index)`

### `alerts`

```
id                    = alert_id
customer_id
tx_id
wallet_id
applicant_id
alert_type
severity
status
assigned_staff_id
reason_text
created_at
updated_at
```

### `cba_requests`

```
id                    = cba_request_id
cba_ref
request_type
customer_id
external_user_id
period_from
period_to
due_at
status                received | fulfilled | rejected | expired
decision
export_id
payload_asked         jsonb
created_at
updated_at
```

Unique: `cba_ref`

### `provider_connections`

```
id                    = provider_connection_id
provider
mode
display_name
scopes                text[]
secret_ref            text      vault pointer only
webhook_url
status                active | disabled
created_at
updated_at
```

### `attachments`

```
id                    = raw_attachment_id
related_type
related_id
kind                  provider_raw | export_file | staff_file
sha256
bytes                 int
stored_as             local_file | object_store
path                  text      relative to CASP data dir
created_at
```

Default: store Sumsub/Elliptic raw JSON here, gzipped. Not in `payload`.

### `staff`

```
id
email
name
role                  owner | compliance | operator | auditor | readonly
status                active | disabled
created_at
```

`actor_id` for staff actions = `staff.id`.

---

## 7. Secrets vault (not ledger)

File or OS keychain. Never replicated into `ledger_entries.payload`.

```
secrets_vault
─────────────
secret_ref            text PK     e.g. "sumsub.prod.app_token"
provider_connection_id ulid
kind                  app_token | webhook_secret | kyt_key
ciphertext            bytes
key_algo              xchacha20poly1305
created_at
rotated_at
```

Desktop: encrypt with a machine key + staff passphrase.  
Hosted: KMS envelope. Same `secret_ref` name.

---

## 8. How a CASP day writes

### Create customer + start KYC

1. `customer.created`
2. `applicant.created` (adapter called Sumsub, got `provider_ref`)
3. `applicant.link_issued` (URL shown in UI / copied to user)

### Webhook or “Fetch user data”

1. `provider.webhook_received` or `provider.fetch_requested`  
   payload: `{ provider, provider_ref, applicant_id }`
2. Adapter normalizes.
3. `applicant.status_changed` with `kyc_status`, `aml_status`, doc snapshot.
4. Projection `applicants` + `customers.current_kyc_status` update.

### Book a transfer

1. Optional `wallet.linked` if new address.
2. Optional `wallet.screened` / `tx.screened`.
3. `tx.recorded` with `status=pending|booked`.
4. If screen hold → `tx.status_changed` to `held` + `alert.opened`.

### CBA asks for a customer

1. `cba.request_received`
2. Staff or policy builds export from projections + hash range.
3. `export.generated`
4. `cba.request_fulfilled` with `export_id`.

Nothing is sent to CBA that is not already a ledger entry or a projection of one.

---

## 9. What is stored vs what is pointed at

| Data                                        | Where                                       |
| ------------------------------------------- | ------------------------------------------- |
| Customer account identity                   | `customers` + events                        |
| KYC decision, doc type, name on doc, expiry | `applicants` + `applicant.status_changed`   |
| Passport image, selfie, video               | **not stored** (stay at Sumsub)             |
| Sumsub full JSON                            | `attachments` if CASP enables “archive raw” |
| Wallet address + last risk                  | `wallets`                                   |
| Every movement of value                     | `transactions`                              |
| Regulator pull                              | `cba_requests` + `export.*`                 |
| API keys                                    | `secrets_vault` only                        |

If a vault pack requires local copy of documents, add `attachments.kind = kyc_document` and a hash. Do not put base64 in `payload`.

---

## 10. Indexes the CASP app needs

```
ledger_entries (seq)
ledger_entries (entry_type, recorded_at)
ledger_entries (customer_id, seq)
ledger_entries (related_id, related_type)

customers (external_user_id)
applicants (provider, provider_ref)
applicants (customer_id, updated_at)
wallets (chain, address)
transactions (customer_id, occurred_at)
transactions (chain, txid)
cba_requests (cba_ref)
cba_requests (status, due_at)
alerts (status, severity)
```

---

## 11. API / UI variable names

Use the same names in TypeScript as in the DB. No mapping layer.

```ts
type KycStatus =
  | "not_started"
  | "link_issued"
  | "pending"
  | "need_docs"
  | "approved"
  | "rejected"
  | "expired"
  | "overridden";

type TxDirection = "in" | "out" | "internal";
type AssetType = "crypto" | "fiat";

interface TxRecordedPayload {
  tx_id: string;
  customer_id: string;
  direction: TxDirection;
  tx_type:
    | "deposit"
    | "withdrawal"
    | "trade"
    | "transfer"
    | "fee"
    | "adjustment"
    | "other";
  status:
    | "draft"
    | "pending"
    | "screening"
    | "held"
    | "booked"
    | "settled"
    | "failed"
    | "reversed"
    | "canceled";
  asset_type: AssetType;
  asset: string;
  chain?: string;
  amount_minor: number;
  decimals: number;
  // …
}
```

Frontend display labels belong in the vault pack (`tx_type.deposit.label.hy` = "Մուտք"), not in code.

---

## 12. Vault pack hook (jurisdiction, not schema)

`vault_pack_id = "am-cba-v1"` may declare:

```
required_on_customer     ["legal_name", "residency"]
required_on_applicant    ["doc_type", "doc_country"]
required_on_tx           ["direction", "asset", "amount_minor", "occurred_at"]
kyc_only_fields          ["dob", "doc_valid_until", "name_on_doc"]
cba_export_columns       ["external_user_id", "kyc_status", "txid", "amount_minor", "asset", "provided_asset", "provided_amount_minor", "provided_rail", "fee_type", "fee_amount_minor", "fee_asset", "vat_amount_minor"]
enums.tx_type.extra      []
jurisdiction_fields.tx   { "purpose_code": "string?" }
```

Unknown pack fields go to `payload.jurisdiction_fields.purpose_code`.  
Do not ALTER TABLE for a new country.

---

## 13. Genesis + first rows on a fresh install

```
seq=1  entry_type=casp.profile_set     prev_hash=sha256:genesis
seq=2  entry_type=staff.created        actor = that staff
seq=3  entry_type=provider.connected   if they pasted a Sumsub token
```

Until `casp.profile_set` exists, refuse KYC and CBA endpoints.

---

## 14. Minimal CBA export object (from this ledger)

```
{
  "casp_id": "<id from profile>",
  "cba_casp_code": "…",
  "cba_ref": "…",
  "generated_at": "2026-09-22T18:15:03.441Z",
  "entry_seq_from": 1,
  "entry_seq_to": 4402,
  "head_hash": "sha256:…",
  "customer": { "customer_id", "external_user_id", "current_kyc_status", "risk_rating" },
  "applicant": { "provider", "provider_ref", "kyc_status", "aml_status", "doc_type", "doc_country" },
  "transactions": [ { "tx_id", "direction", "asset", "amount_minor", "decimals", "txid", "status", "occurred_at" } ]
}
```

No images. No secrets. No raw provider dump unless the request_type explicitly asks and the pack allows it.

---

## 15. Out of this file on purpose

- Sumsub share-token / donor-recipient (pair sharing is not a ledger concern)
- Hosted tenant billing
- CBA’s own database
- How the desktop wrapper is built

Those consume this ledger. They do not extend its keys.
