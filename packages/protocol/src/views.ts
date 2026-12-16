export type ComplianceState =
  | "UNASSESSED"
  | "CHECKS_PENDING"
  | "APPROVED"
  | "MANUAL_REVIEW"
  | "EDD_REQUIRED"
  | "RESTRICTED"
  | "REJECTED";

export type RiskBand = "low" | "medium" | "high";

export interface Customer {
  id: string;
  ref: string;
  name: string;
  type: "Individual" | "Legal entity";
  jurisdiction: string;
  state: ComplianceState;
  risk: RiskBand;
  openCases: number;
  lastActivity: string;
  onboarded: string;
  screening: { sanctions: string; pep: string; adverseMedia: string };
}

export interface CaseRecord {
  id: string;
  subject: string;
  customerId: string;
  type:
    | "Sanctions hit"
    | "PEP review"
    | "EDD"
    | "Transaction alert"
    | "Manual review";
  priority: "low" | "medium" | "high";
  status:
    "Unassigned" | "In review" | "Waiting customer" | "Escalated" | "Resolved";
  assignee: string;
  opened: string;
  sla: string;
}

export interface PolicyRecord {
  id: string;
  name: string;
  version: string;
  status: "Draft" | "Published" | "Archived";
  scope: string;
  updated: string;
  updatedBy: string;
}

export interface RegRequest {
  id: string;
  ref: string;
  casp: string;
  subject: string;
  legalBasis: string;
  categories: string[];
  status:
    | "Draft"
    | "Awaiting approval"
    | "Sent"
    | "Under review"
    | "Clarification"
    | "Partially approved"
    | "Responded"
    | "Declined";
  created: string;
  due: string;
  requester: string;
}

export interface AuditEvent {
  id: string;
  at: string;
  actor: string;
  action: string;
  target: string;
  scope: string;
  severity?: "info" | "notice" | "elevated";
  ip?: string;
  channel?: "Console" | "API" | "System" | "Portal";
  detail?: string;
  hash?: string;
}

export interface MonitoringAlert {
  id: string;
  at: string;
  rule: string;
  ruleId: string;
  customerId: string;
  subject: string;
  asset: string;
  amount: string;
  exposure: string;
  severity: "low" | "medium" | "high";
  status: "New" | "Triaging" | "Escalated" | "Dismissed";
  wallet: string;
}

export interface ReportDefinition {
  id: string;
  name: string;
  category: "Operational" | "Compliance" | "Regulator-ready";
  description: string;
  formats: string[];
  lastRun: string;
  cadence: string;
}

export interface EvidenceItem {
  id: string;
  label: string;
  kind: "Document" | "Selfie" | "Liveness" | "Provider report";
  provider: string;
  captured: string;
  retention: string;
  classification: "Restricted" | "Highly restricted";
}

export interface ClarificationMessage {
  id: string;
  requestId: string;
  from: "CBA" | "CASP";
  author: string;
  at: string;
  body: string;
}

export interface PolicyRule {
  id: string;
  when: string;
  then: string;
  severity: "low" | "medium" | "high";
}

export interface CaseNote {
  id: string;
  at: string;
  author: string;
  body: string;
  kind: "note" | "decision" | "system";
}

export const complianceStateLabel: Record<ComplianceState, string> = {
  UNASSESSED: "Unassessed",
  CHECKS_PENDING: "Checks pending",
  APPROVED: "Approved",
  MANUAL_REVIEW: "Manual review",
  EDD_REQUIRED: "EDD required",
  RESTRICTED: "Restricted",
  REJECTED: "Rejected",
};

export const brandingDefaults = {
  displayName: "",
  supportEmail: "",
  primaryColor: "#0F766E",
  logoText: "",
  customDomain: "",
  locale: "Armenian (hy-AM)",
};
