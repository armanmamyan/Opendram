export interface VaultRecord {
  name: string;
  content: string;
}

const identifier = "[A-Za-z0-9_-]+";
const recordFiles = [
  /^vault\.yaml$/,
  /^config\/(org|assets|naming|pack|custom-pack|fields|kyc)\.yaml$/,
  new RegExp(
    `^config/risk-forms/(?:\\.versions/)?${identifier}(?:\\.v[0-9]+)?\\.yaml$`,
  ),
  new RegExp(`^(subjects|wallets|cases|orders)/${identifier}\\.md$`),
  new RegExp(`^subjects/${identifier}/files\\.json$`),
  new RegExp(`^transactions/drafts/${identifier}\\.json$`),
  /^transactions\/[0-9]{4}\/[0-9]{2}\.jsonl$/,
  /^links\/(subject-wallets|subject-transactions|wallet-transactions)\.jsonl$/,
  /^(audit|kyt|kyc|transactions)\/events\.jsonl$/,
  /^risk\/assessments\.jsonl$/,
  /^rates\/rates\.jsonl$/,
];

export function isVaultRecord(name: string): boolean {
  return name.length < 240 && recordFiles.some((pattern) => pattern.test(name));
}
