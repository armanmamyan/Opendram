import {
  CHAINS,
  DISBURSED_RAILS,
  FEE_SIDES,
  FEE_TYPES,
  FILE_KINDS,
  FX_SOURCES,
  AML_STATUSES,
  KYC_EVENT_TYPES,
  KYC_LEVELS,
  KYC_METHODS,
  KYC_STATUSES,
  PROVIDED_RAILS,
  RISK_LEVELS,
  SETTLEMENTS,
  SOURCES_OF_FUNDS,
  SUBJECT_KINDS,
  SUBJECT_STATUSES,
  SUBJECT_TX_ROLES,
  SUBJECT_WALLET_ROLES,
  TX_DIRECTIONS,
  TX_KINDS,
  TX_STATUSES,
  VENUES,
  WALLET_TX_SIDES,
} from "../schema/enums.ts";
import type { VaultConfig } from "../schema/vault-config.ts";

const list = (values: readonly string[]) =>
  values.map((v) => `\`${v}\``).join(" | ");

/** Generated at vault create; regenerated if missing. Agents read this first. */
export function agentsMd(config: VaultConfig): string {
  return `# AGENTS.md — how AI tools may touch this vault

This folder is a **Open Dram** (\`${config.format}/${config.schemaVersion}\`) for **${config.org.displayName}**.
It is the firm's own operations ledger. The application that reads it is installed
separately and is **not** part of this folder. Never edit the application install.

## Read first

- \`HELP/DATA-MODEL.md\` — field dictionary
- \`HELP/USING-WITH-AI.md\` — which tools to point here, and how
- \`.agents/skills/open-dram-vault/SKILL.md\` — task playbook (KYC notes, proposals)

Claude Code also reads \`CLAUDE.md\`. Cursor, Codex, Copilot, Gemini CLI, Zed and
others read this file. Nested \`subjects/AGENTS.md\` and \`transactions/AGENTS.md\`
scope the same rules to those folders.

## Allowed

- Read anything except \`.index/\` and \`.lock\`.
- Create or update the **Markdown body** (below the frontmatter) of \`subjects/*.md\`,
  \`wallets/*.md\`, \`cases/*.md\`: source-of-funds narrative, review notes, comments.
- Propose new records by writing a JSON file under \`proposals/\` for the operator
  to review in the app (**Help → Use with AI tools**). Prefer proposals over
  direct edits of frontmatter.

## Jurisdiction pack

- Respect \`config/pack.yaml\`. Do not rename keys. Put unknown country fields in \`extras\`.
- Disk keys (e.g. \`taxId\`) never change per country; only labels, visibility and required flags do.
- CUSTOM requirements are edited in the app (Settings). Do not hand-edit \`config/custom-pack.yaml\`.

## Forbidden

- Do not rewrite \`hash\` or \`prevHash\` on any line of \`transactions/**/*.jsonl\` or \`kyc/events.jsonl\`.
- Do not edit \`kyc/\`, \`config/kyc.yaml\`, or the KYC keys in subject frontmatter
  (\`kycStatus\`, \`currentApplicantId\`, \`kycOverridden\`, \`verifiedAt\`). KYC moves
  only through the app (Manual KYC, Sumsub Fetch, compliance override).
- Do not delete or reorder lines in \`transactions/\`, \`links/\`, or \`audit/\`.
- Do not edit \`.index/\` (cache) or \`.lock\`.
- Do not change \`schemaVersion\` anywhere.
- Do not paste document numbers, addresses or wallet keys into files outside \`subjects/\`.
- Do not point an agent at the application install (\`Open Dram.app\`, \`Program Files\\\\Open Dram\`).

## Enums (locked)

| Field | Values |
|---|---|
| subject.kind | ${list(SUBJECT_KINDS)} |
| subject.status | ${list(SUBJECT_STATUSES)} |
| subject.risk / wallet.risk | ${list(RISK_LEVELS)} |
| subject.kycLevel | ${list(KYC_LEVELS)} |
| subject.kycStatus (engine-owned) | ${list(KYC_STATUSES)} |
| kyc default method | ${list(KYC_METHODS)} |
| applicant aml_status | ${list(AML_STATUSES)} |
| kyc event type | ${list(KYC_EVENT_TYPES)} |
| file.kind | ${list(FILE_KINDS)} |
| wallet.chain | ${list(CHAINS)} |
| link.subjectWallet.role | ${list(SUBJECT_WALLET_ROLES)} |
| link.walletTx.side | ${list(WALLET_TX_SIDES)} |
| link.subjectTx.role | ${list(SUBJECT_TX_ROLES)} |
| tx.status | ${list(TX_STATUSES)} |
| tx.direction | ${list(TX_DIRECTIONS)} |
| tx.kind | ${list(TX_KINDS)} |
| tx.settlement | ${list(SETTLEMENTS)} |
| tx.venue | ${list(VENUES)} |
| tx.providedRail | ${list(PROVIDED_RAILS)} |
| tx.disbursedRail | ${list(DISBURSED_RAILS)} |
| tx.feeType | ${list(FEE_TYPES)} |
| tx.feeSide | ${list(FEE_SIDES)} |
| tx.sourceOfFunds | ${list(SOURCES_OF_FUNDS)} |
| tx.fxSource | ${list(FX_SOURCES)} |

## Proposals

Write \`proposals/<short-name>.json\` shaped like:

\`\`\`json
{ "kind": "subject.upsert", "payload": { "displayName": "…", "kind": "natural_person" }, "note": "why" }
\`\`\`

Allowed \`kind\`: \`subject.upsert\`, \`wallet.upsert\`, \`case.upsert\`,
\`link.subjectWallet.set\`, \`link.subjectTx.set\`, \`link.walletTx.set\`,
\`tx.draft.save\`.

The operator applies or dismisses proposals in the app. Corrections to posted
transactions are **always** a new \`adjustment\` row with \`replacesId\`; never edit
a posted line.
`;
}

/** Claude Code does not read AGENTS.md natively; this one-line bridge imports it. */
export function claudeMd(): string {
  return `@AGENTS.md

This folder is a Open Dram operations ledger (Markdown / YAML / JSONL), not the
application. For KYC narratives, proposals and field help, also load
\`.claude/skills/open-dram-vault/SKILL.md\`.
`;
}

export function copilotInstructionsMd(): string {
  return `This is a Open Dram vault (local operations ledger), not a software repository.

Follow AGENTS.md at the vault root. Task playbook:
.github/skills/open-dram-vault/SKILL.md

Do not rewrite hash/prevHash, edit .index/, audit/, or the Open Dram app install.
`;
}

export function cursorRuleMd(): string {
  return `---
description: Open Dram vault — local operations ledger rules for any edit in this folder
alwaysApply: true
---

Follow \`AGENTS.md\` at the vault root. Task playbook:
\`.agents/skills/open-dram-vault/SKILL.md\`.

Never rewrite \`hash\` / \`prevHash\`, never edit \`.index/\` or \`audit/\`, never
point tools at the Open Dram application install.
`;
}

export function subjectsAgentsMd(): string {
  return `# subjects/

Markdown **body** (everything below the closing \`---\` of the YAML frontmatter)
is yours to edit: KYC narrative, source of funds, review notes.

Do not change YAML frontmatter, ids, or \`schemaVersion\`. To add or restructure
a subject, write a JSON file under \`../proposals/\` instead.

See \`../AGENTS.md\` for locked enums and \`../HELP/DATA-MODEL.md\` for fields.
`;
}

export function transactionsAgentsMd(): string {
  return `# transactions/

Posted files \`YYYY/MM.jsonl\` are append-only and hash-chained. Never edit,
delete or reorder lines. Never rewrite \`hash\` or \`prevHash\`.

\`drafts/*.json\` are unposted. Prefer a file under \`../proposals/\` with
\`kind: "tx.draft.save"\` over writing drafts directly.

Corrections to a posted row are a new adjustment with \`replacesId\`, applied by
the operator in the app.

A row may carry a \`deal\` block (several asset movements, services, charges,
totals and a posting snapshot). The app computes its totals and the ledger
fields; never edit them by hand.

\`events.jsonl\` records what changes after posting (customer signed,
per-movement settlement, document exports). It is append-only and
hash-chained like the rows: never edit, delete or reorder lines.
`;
}

export function kycAgentsMd(): string {
  return `# kyc/

\`events.jsonl\` is the KYC ledger: applicant and provider events
(\`applicant.created\`, \`applicant.link_issued\`, \`applicant.status_changed\`,
\`applicant.fetched\`, \`applicant.manual_override\`, \`provider.*\`). It is
append-only and hash-chained. Never edit, delete or reorder lines. Never
rewrite \`hash\` or \`prevHash\`.

The subject's \`kycStatus\` is a copy of the current applicant's status. It is
written by the app, never by hand. Sumsub keys are not in this folder: they are
in the operating system keychain of the computer that connected Sumsub.

To change a KYC decision, the operator uses the app (Manual KYC, Fetch, or a
compliance override with a reason). Proposals cannot change KYC.
`;
}

/** Agent Skills standard playbook. Identical copies are written to .agents, .claude and .github. */
export function vaultSkillMd(): string {
  return `---
name: open-dram-vault
description: Help a CASP operator work in this Open Dram vault. Use when writing KYC or source-of-funds narratives, case comments, proposing new subjects/wallets/cases/drafts, or when the user asks an AI tool to update vault documents. Do not use for editing the Open Dram application install.
---

# Help in this vault

You are in a **Open Dram vault folder**, not the application. The ledger is plain
Markdown, YAML and JSONL.

## Before any edit

1. Read \`AGENTS.md\` at the vault root (three levels up from this file). It is
   the contract: allowed paths, locked enums, forbidden hash-chain edits.
2. Read \`HELP/DATA-MODEL.md\` for field meanings.
3. Read \`config/pack.yaml\` for jurisdiction labels and required flags. Disk
   keys never change; unknown country fields go in \`extras\`. CUSTOM requirements
   are edited in Settings — do not hand-edit \`config/custom-pack.yaml\`.
4. Match the vault locale (\`vault.yaml\` → \`locale\`: \`hy\` / \`ru\` / \`en\`).

## How to help

### Narrative on existing records (preferred)

Subjects, wallets and cases are Markdown with YAML frontmatter.

- You MAY replace or extend the Markdown **body** (after the closing \`---\`).
- You MUST NOT change frontmatter keys, ids, \`schemaVersion\`, hashes or counters.
- Do not invent document numbers, wallet addresses or transaction hashes.

A useful KYC body covers: who the person or entity is, source of funds, how
wallets were verified, residual risk, and what is still missing.

### New or restructured records (always a proposal)

Do not invent ids or write new \`subjects/SUB-*.md\` frontmatter yourself.
Write \`proposals/<short-name>.json\`:

\`\`\`json
{
  "kind": "subject.upsert",
  "payload": {
    "kind": "natural_person",
    "displayName": "Example Name",
    "firstName": "Example",
    "lastName": "Name"
  },
  "note": "why this should be added"
}
\`\`\`

Allowed \`kind\`: \`subject.upsert\`, \`wallet.upsert\`, \`case.upsert\`,
\`link.subjectWallet.set\`, \`link.subjectTx.set\`, \`link.walletTx.set\`,
\`tx.draft.save\`.

The operator applies proposals in the app: **Help → Use with AI tools**.

Posted transactions are never edited. A correction is \`tx.draft.save\` for the
operator to post as an adjustment with \`replacesId\`.

### Documents

Do not copy identity-document images. You may describe what an attached file
appears to show in the subject body.

## Never

- Edit posted \`transactions/**/*.jsonl\` lines, \`hash\`, \`prevHash\`, \`audit/\`,
  \`.index/\` or \`.lock\`.
- Point the user at the app install (\`Open Dram.app\` / Program Files). Point them
  at this folder.
`;
}

export function readmeMd(config: VaultConfig): string {
  return `# ${config.org.displayName}

Open Dram folder. Format \`${config.format}/${config.schemaVersion}\`. Created ${config.createdAt}.

- Open this folder with the Open Dram app.
- Copy the whole folder to move or back up the ledger.
- See \`AGENTS.md\` before pointing an AI tool at it.
- \`HELP/\` explains the data model and the product tour.

This file is generated once and yours to edit.
`;
}

export function usingWithAiMd(): string {
  return `# Use with AI tools

1. **The application is locked.** Do not point an agent at the installed app
   (\`C:\\Program Files\\Open Dram\` or \`Open Dram.app\`). It is not editable.
2. **Point the agent at this vault folder.** It is plain Markdown, YAML and JSONL.
3. **Read \`AGENTS.md\` first.** It lists what is allowed and the locked enums.
4. **Allowed:** create or update subject narrative (Markdown body), propose new
   records via a file under \`proposals/\`. The operator applies proposals in
   the app (**Help → Use with AI tools**).
5. **Forbidden:** rewriting \`hash\` / \`prevHash\`, deleting \`audit/\`, editing
   \`.index/\`, editing the app install.

This folder ships a cross-tool agent pack so the same rules load in Claude Code,
Codex, Cursor, Copilot, Gemini CLI, Grok and others:

| File | Who reads it |
|---|---|
| \`AGENTS.md\` | Codex, Cursor, Copilot, Gemini CLI, Zed, Amp, … |
| \`CLAUDE.md\` | Claude Code (imports \`AGENTS.md\`) |
| \`.agents/skills/open-dram-vault/SKILL.md\` | Grok and other Agent Skills clients |
| \`.claude/skills/open-dram-vault/SKILL.md\` | Claude Code skills |
| \`.github/skills/open-dram-vault/SKILL.md\` | GitHub Copilot |
| \`.github/copilot-instructions.md\` | Copilot coding agent |
| \`.cursor/rules/open-dram-vault.mdc\` | Cursor |

## Claude Code

\`\`\`text
cd "/path/to/MyDesk.opendram"
# then: read AGENTS.md and HELP/DATA-MODEL.md
# propose KYC narrative updates in subjects/*.md
\`\`\`

## Codex CLI

\`\`\`text
codex --cd "/path/to/MyDesk.opendram"
\`\`\`

## Cursor / Copilot / Grok / other

Open the vault folder as the workspace. Do not open the application install
directory. The files above load automatically.

Prefer writing a file under \`proposals/\` for the operator to apply in the app.
`;
}

export function dataModelMd(): string {
  return `# Data model (casp-vault/1) · Տվյալների մոդել

| Folder | What | Ինչ |
|---|---|---|
| \`vault.yaml\` | vault id, org, locale, counters | պահոցի նույնացուցիչ, կազմակերպություն, լեզու |
| \`config/\` | org, naming pack, assets | կազմակերպություն, անվանումներ, ակտիվներ |
| \`subjects/SUB-*.md\` | KYC person or company; body = narrative | KYC անձ կամ ընկերություն |
| \`subjects/SUB-*/files/\` + \`files.json\` | attached KYC documents with sha256 | կցված փաստաթղթեր |
| \`wallets/WAL-*.md\` | one address on one chain | մեկ հասցե մեկ շղթայում |
| \`transactions/YYYY/MM.jsonl\` | posted rows, append-only, hash-chained | հաստատված գործարքներ |
| \`transactions/drafts/\` | unposted drafts | սևագրեր |
| \`links/*.jsonl\` | subject↔wallet, subject↔tx, wallet↔tx | կապեր |
| \`cases/CASE-*.md\` | reviews and alerts | դեպքեր |
| \`audit/events.jsonl\` | who did what, append-only | աուդիտ |
| \`exports/\` | XLSX / PDF / MD packs | արտահանումներ |
| \`seed/\` | sample desk (only while installed) | փորձնական տվյալներ |

## Transaction fields · Գործարքի դաշտեր

| Field | Meaning | Նշանակություն |
|---|---|---|
| \`bookedAt\` | when concluded, with Asia/Yerevan offset | կնքման ամսաթիվ և ժամ |
| \`direction\` | buy, sell, transfer_in, transfer_out, exchange, fee, adjustment, other | գործարքի տեսակ |
| \`asset\` / \`assetOut\` | asset bought/sold; second asset for exchange | կրիպտոակտիվ |
| \`qty\` / \`qtyOut\` | decimal strings | քանակ |
| \`price\` | price or rate | գին / փոխարժեք |
| \`quoteCcy\` / \`notionalQuote\` | ISO currency and total volume | արժույթ և ծավալ |
| \`settlement\` | cash, non_cash, mixed, none | կանխիկ / անկանխիկ |
| \`provided*\` | money the CASP received: asset, minor amount, rail, ref | ստացված միջոց |
| \`disbursed*\` | money the client received | տրամադրված միջոց |
| \`feeType\` / \`feeAmountMinor\` / \`feeAsset\` / \`vat*\` | service fee, separate from qty | միջնորդավճար և ԱԱՀ |
| \`txRef\` | chain tx hash or internal ref | նույնականացուցիչ |
| \`fromWalletId\` / \`toWalletId\` | settlement addresses | հաշվարկային հասցեներ |
| \`primarySubjectId\` | the customer | հաճախորդ |
| \`replacesId\` | for void/adjustment rows | փոխարինվող գործարք |

Money is always a decimal string. IDs are \`PREFIX-<ulid>\`; the UI shows a short local number.
`;
}

export function tourMd(): string {
  return `# Product tour (text version)

1. Vault name and the offline badge — this folder is your ledger.
2. Subjects — your KYC book.
3. Open a sample person — files and wallets tabs.
4. Attach a second wallet to the same person.
5. Transactions — filter by that person.
6. Open a transaction — subject plus from/to wallets.
7. Cross-check — an orphan wallet with no owner.
8. Export menu — XLSX, PDF, Markdown.
9. Help → Use with AI tools.
10. Settings → Plan: Upgrade and Invite members open the website (coming soon).
`;
}

export function seedReadmeMd(): string {
  return `# Sample desk

Everything in this \`seed/\` folder is **fake** example data: three subjects, four
wallets (one deliberately without an owner), eight transactions and one case.
The app shows these rows next to yours so the tour has something to click.

Two sample deal drafts sit with your own drafts in \`transactions/drafts/\`
(ids starting \`TX-0SEEDTXN\`). Their Operator is your local account. One is
ready to post; the walk-in customer's waits for KYC.

To delete them: **Help → Remove sample desk**. That removes this folder and any
sample draft you have not posted. Rows you created yourself are never touched.

Never copy these names, documents or addresses into real records.
`;
}
