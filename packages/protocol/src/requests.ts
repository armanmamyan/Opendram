export type RequestKind =
  | "person"
  | "wallet"
  | "transaction"
  | "txrange"
  | "threshold"
  | "residency"
  | "country"
  | "attribution"
  | "dataset"
  | "fullfile";

export interface RequestKindMeta {
  kind: RequestKind;
  labelKey: string;
  scenarioKey: string;
  summaryKey: string;
  categories: string[];
}

export const requestKinds: RequestKindMeta[] = [
  {
    kind: "person",
    labelKey: "cbaPages.kind.person.label",
    scenarioKey: "cbaPages.kind.person.scenario",
    summaryKey: "cbaPages.kind.person.summary",
    categories: [
      "Identity attributes",
      "Compliance state",
      "Case summary",
      "Transaction summary",
      "Wallet registry",
    ],
  },
  {
    kind: "wallet",
    labelKey: "cbaPages.kind.wallet.label",
    scenarioKey: "cbaPages.kind.wallet.scenario",
    summaryKey: "cbaPages.kind.wallet.summary",
    categories: [
      "Wallet registry",
      "Wallet attribution",
      "KYT screening result",
      "Transaction summary",
    ],
  },
  {
    kind: "transaction",
    labelKey: "cbaPages.kind.transaction.label",
    scenarioKey: "cbaPages.kind.transaction.scenario",
    summaryKey: "cbaPages.kind.transaction.summary",
    categories: [
      "Transaction record",
      "Wallet attribution",
      "KYT screening result",
      "Source evidence",
    ],
  },
  {
    kind: "txrange",
    labelKey: "cbaPages.kind.txrange.label",
    scenarioKey: "cbaPages.kind.txrange.scenario",
    summaryKey: "cbaPages.kind.txrange.summary",
    categories: [
      "Transaction summary",
      "Transaction record",
      "Identity attributes",
    ],
  },
  {
    kind: "threshold",
    labelKey: "cbaPages.kind.threshold.label",
    scenarioKey: "cbaPages.kind.threshold.scenario",
    summaryKey: "cbaPages.kind.threshold.summary",
    categories: [
      "Transaction summary",
      "Transaction record",
      "Identity attributes",
    ],
  },
  {
    kind: "residency",
    labelKey: "cbaPages.kind.residency.label",
    scenarioKey: "cbaPages.kind.residency.scenario",
    summaryKey: "cbaPages.kind.residency.summary",
    categories: [
      "Transaction summary",
      "Identity attributes",
      "Compliance state",
    ],
  },
  {
    kind: "country",
    labelKey: "cbaPages.kind.country.label",
    scenarioKey: "cbaPages.kind.country.scenario",
    summaryKey: "cbaPages.kind.country.summary",
    categories: [
      "Identity attributes",
      "Compliance state",
      "Transaction summary",
    ],
  },
  {
    kind: "attribution",
    labelKey: "cbaPages.kind.attribution.label",
    scenarioKey: "cbaPages.kind.attribution.scenario",
    summaryKey: "cbaPages.kind.attribution.summary",
    categories: [
      "Transaction summary",
      "Wallet attribution",
      "KYT screening result",
    ],
  },
  {
    kind: "dataset",
    labelKey: "cbaPages.kind.dataset.label",
    scenarioKey: "cbaPages.kind.dataset.scenario",
    summaryKey: "cbaPages.kind.dataset.summary",
    categories: [
      "Transaction summary",
      "Transaction record",
      "Identity attributes",
      "Compliance state",
      "Wallet registry",
    ],
  },
  {
    kind: "fullfile",
    labelKey: "cbaPages.kind.fullfile.label",
    scenarioKey: "cbaPages.kind.fullfile.scenario",
    summaryKey: "cbaPages.kind.fullfile.summary",
    categories: [
      "Identity attributes",
      "Compliance state",
      "Case summary",
      "Wallet registry",
      "Wallet attribution",
      "KYT screening result",
      "Transaction record",
      "Source evidence",
      "Retention statement",
    ],
  },
];

export const kindMeta = (kind: RequestKind): RequestKindMeta =>
  requestKinds.find((k) => k.kind === kind) ?? requestKinds[0]!;

export const countryAttributes = [
  "Residency (tax)",
  "Citizenship / nationality",
  "Country of registration",
  "Registered address",
  "Document issuing country",
] as const;

export const residencyTests = [
  "Declared tax residency",
  "Registered address in Armenia",
  "Identity document issuing country",
] as const;

export const fxMethodologies = [
  "CBA official rate on the transaction date",
  "CBA official rate on the request date",
  "Execution-time rate recorded by the CASP",
] as const;

export const artefactTypes = ["Retention statement only"] as const;

export const settlementMethodFilters = [
  "Any",
  "Cash",
  "Bank transfer",
  "Card",
  "Other non-cash",
] as const;

export interface RequestParams {
  identifierType?: string;
  identifier?: string;
  walletAddress?: string;
  network?: string;
  txHash?: string;
  txReference?: string;
  thresholdAmount?: string;
  thresholdCurrency?: string;
  fxMethodology?: string;
  aggregation?: "Per transaction" | "Per customer per day";
  rangeMinAmount?: string;
  rangeMaxAmount?: string;
  rangeAsset?: string;
  rangeSettlementMethod?: string;
  residencyTest?: string;
  country?: string;
  countryAttribute?: string;
  attributionProvider?: string;
  attributionCountry?: string;
  interactionRef?: string;
  artefactType?: string;
  dsMinAmount?: string;
  dsMaxAmount?: string;
  dsCurrency?: string;
  dsFxMethodology?: string;
  dsAsset?: string;
  dsSettlementMethod?: string;
  dsChannel?: string;
  dsResidency?: "Any" | "Residents only" | "Non-residents only";
  dsCountry?: string;
  dsCountryAttribute?: string;
  dsRisk?: "Any" | "high" | "medium" | "low";
  dsAggregation?: "Per transaction" | "Per customer per day";
  fileSubjectRef?: string;
  includeClosedCases?: boolean;
}

export type RequestStatus =
  | "Draft"
  | "Awaiting approval"
  | "Sent"
  | "Under review"
  | "Clarification"
  | "Partially approved"
  | "Responded"
  | "Declined";

export interface TypedRequest {
  id: string;
  ref: string;
  kind: RequestKind;
  casp: string;
  legalBasis: string;
  purpose: string;
  periodFrom: string;
  periodTo: string;
  params: RequestParams;
  categories: string[];
  status: RequestStatus;
  created: string;
  due: string;
  requester: string;
  campaignId?: string;
  campaignLabel?: string;
}

export const TODAY = "2026-08-13";

export function addWorkingDays(date: string, days: number) {
  const d = new Date(date + "T00:00:00");
  let left = days;
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    const day = d.getDay();
    if (day !== 0 && day !== 6) left -= 1;
  }
  return d.toISOString().slice(0, 10);
}

export const RESPONSE_WORKING_DAYS = 5;

export const defaultDue = (from = TODAY) =>
  addWorkingDays(from, RESPONSE_WORKING_DAYS);

export function resolveDue(receivedAt: string, explicitDeadline?: string) {
  return {
    due: explicitDeadline ?? defaultDue(receivedAt),
    basis: explicitDeadline
      ? ("CBA-specified deadline" as const)
      : (`${RESPONSE_WORKING_DAYS} working days from receipt` as const),
    overridden: Boolean(explicitDeadline),
  };
}

/** Stable V2 transport request types. UI kinds remain the wizard vocabulary. */
export type V2RequestType =
  | "PERSON"
  | "WALLET"
  | "TRANSACTION"
  | "FILTERED_TRANSACTION_DATASET"
  | "CUSTOM";

export const kindToV2Type: Record<RequestKind, V2RequestType> = {
  person: "PERSON",
  wallet: "WALLET",
  transaction: "TRANSACTION",
  fullfile: "CUSTOM",
  txrange: "FILTERED_TRANSACTION_DATASET",
  threshold: "FILTERED_TRANSACTION_DATASET",
  residency: "FILTERED_TRANSACTION_DATASET",
  country: "FILTERED_TRANSACTION_DATASET",
  attribution: "FILTERED_TRANSACTION_DATASET",
  dataset: "FILTERED_TRANSACTION_DATASET",
};

export const categoryLabelToCode: Record<string, string> = {
  "Identity attributes": "IDENTITY_PROFILE",
  "Compliance state": "COMPLIANCE_STATE",
  "Case summary": "CASE_SUMMARY",
  "Transaction summary": "TRANSACTIONS",
  "Transaction record": "TRANSACTIONS",
  "Wallet registry": "WALLET_REGISTRY",
  "Wallet attribution": "WALLET_ATTRIBUTION",
  "KYT screening result": "KYT",
  "Source evidence": "VAULT_OBJECTS",
  "Retention statement": "RETENTION_STATEMENT",
};
