import path from "node:path";

/** Every path inside a vault, in one place. */
export class VaultPaths {
  readonly root: string;
  constructor(root: string) {
    this.root = path.resolve(root);
  }

  get vaultYaml() {
    return path.join(this.root, "vault.yaml");
  }
  get agentsMd() {
    return path.join(this.root, "AGENTS.md");
  }
  get claudeMd() {
    return path.join(this.root, "CLAUDE.md");
  }
  get readmeMd() {
    return path.join(this.root, "README.md");
  }
  get copilotInstructions() {
    return path.join(this.root, ".github", "copilot-instructions.md");
  }
  get cursorRule() {
    return path.join(this.root, ".cursor", "rules", "open-dram-vault.mdc");
  }
  skillMd(tool: "agents" | "claude" | "github") {
    const dir =
      tool === "agents"
        ? [".agents", "skills", "open-dram-vault"]
        : tool === "claude"
          ? [".claude", "skills", "open-dram-vault"]
          : [".github", "skills", "open-dram-vault"];
    return path.join(this.root, ...dir, "SKILL.md");
  }
  get subjectsAgentsMd() {
    return path.join(this.subjectsDir, "AGENTS.md");
  }
  get transactionsAgentsMd() {
    return path.join(this.txDir, "AGENTS.md");
  }
  get proposalsReadme() {
    return path.join(this.proposalsDir, "README.md");
  }
  get proposalsAppliedDir() {
    return path.join(this.proposalsDir, "applied");
  }
  get proposalsDismissedDir() {
    return path.join(this.proposalsDir, "dismissed");
  }
  get lock() {
    return path.join(this.root, ".lock");
  }
  get helpDir() {
    return path.join(this.root, "HELP");
  }
  get configDir() {
    return path.join(this.root, "config");
  }
  get orgYaml() {
    return path.join(this.configDir, "org.yaml");
  }
  get namingYaml() {
    return path.join(this.configDir, "naming.yaml");
  }
  get packYaml() {
    return path.join(this.configDir, "pack.yaml");
  }
  /** Vault-owned CUSTOM requirements. Survives switching away and back. */
  get customPackYaml() {
    return path.join(this.configDir, "custom-pack.yaml");
  }
  get fieldsYaml() {
    return path.join(this.configDir, "fields.yaml");
  }
  get assetsYaml() {
    return path.join(this.configDir, "assets.yaml");
  }
  get subjectsDir() {
    return path.join(this.root, "subjects");
  }
  subjectMd(id: string) {
    return path.join(this.subjectsDir, `${id}.md`);
  }
  subjectDir(id: string) {
    return path.join(this.subjectsDir, id);
  }
  subjectFilesDir(id: string) {
    return path.join(this.subjectDir(id), "files");
  }
  subjectFilesJson(id: string) {
    return path.join(this.subjectDir(id), "files.json");
  }
  /** config/kyc.yaml — default KYC method + Sumsub connection (no secrets). */
  get kycYaml() {
    return path.join(this.configDir, "kyc.yaml");
  }
  get kycDir() {
    return path.join(this.root, "kyc");
  }
  /** Append-only, hash-chained applicant + provider events. */
  get kycEventsJsonl() {
    return path.join(this.kycDir, "events.jsonl");
  }
  get kycAgentsMd() {
    return path.join(this.kycDir, "AGENTS.md");
  }
  get walletsDir() {
    return path.join(this.root, "wallets");
  }
  walletMd(id: string) {
    return path.join(this.walletsDir, `${id}.md`);
  }
  get casesDir() {
    return path.join(this.root, "cases");
  }
  caseMd(id: string) {
    return path.join(this.casesDir, `${id}.md`);
  }
  /** Client pre-orders: Markdown + frontmatter, like cases. */
  get ordersDir() {
    return path.join(this.root, "orders");
  }
  orderMd(id: string) {
    return path.join(this.ordersDir, `${id}.md`);
  }
  get txDir() {
    return path.join(this.root, "transactions");
  }
  txMonthFile(year: string, month: string) {
    return path.join(this.txDir, year, `${month}.jsonl`);
  }
  get txDraftsDir() {
    return path.join(this.txDir, "drafts");
  }
  txDraft(id: string) {
    return path.join(this.txDraftsDir, `${id}.json`);
  }
  /** Operational events on posted rows (signature, settlement, exports). */
  get txEventsJsonl() {
    return path.join(this.txDir, "events.jsonl");
  }
  get linksDir() {
    return path.join(this.root, "links");
  }
  get subjectWalletsJsonl() {
    return path.join(this.linksDir, "subject-wallets.jsonl");
  }
  get subjectTxJsonl() {
    return path.join(this.linksDir, "subject-transactions.jsonl");
  }
  get walletTxJsonl() {
    return path.join(this.linksDir, "wallet-transactions.jsonl");
  }
  /** Custom scored risk forms, one YAML per form. */
  get riskFormsDir() {
    return path.join(this.configDir, "risk-forms");
  }
  riskFormYaml(id: string) {
    return path.join(this.riskFormsDir, `${id}.yaml`);
  }
  riskFormVersion(id: string, version: number) {
    return path.join(this.riskFormsDir, ".versions", `${id}.v${version}.yaml`);
  }
  get riskDir() {
    return path.join(this.root, "risk");
  }
  /** Filled risk forms and applied levels, append-only and hash-chained. */
  get riskAssessmentsJsonl() {
    return path.join(this.riskDir, "assessments.jsonl");
  }
  get kytDir() {
    return path.join(this.root, "kyt");
  }
  /** Transaction risk factors (KYT), append-only and hash-chained. */
  get kytEventsJsonl() {
    return path.join(this.kytDir, "events.jsonl");
  }
  get ratesDir() {
    return path.join(this.root, "rates");
  }
  /** Daily CBA calculation rates, append-only. */
  get ratesJsonl() {
    return path.join(this.ratesDir, "rates.jsonl");
  }
  get exportsDir() {
    return path.join(this.root, "exports");
  }
  get proposalsDir() {
    return path.join(this.root, "proposals");
  }
  get auditDir() {
    return path.join(this.root, "audit");
  }
  get auditJsonl() {
    return path.join(this.auditDir, "events.jsonl");
  }
  get conflictsDir() {
    return path.join(this.root, "conflicts");
  }
  get indexDir() {
    return path.join(this.root, ".index");
  }

  /** Seed overlay: everything demo lives here so removal is one rm -rf. */
  get seedDir() {
    return path.join(this.root, "seed");
  }
  get seedReadme() {
    return path.join(this.seedDir, "SEED-README.md");
  }
  get seedSubjectsDir() {
    return path.join(this.seedDir, "subjects");
  }
  get seedWalletsDir() {
    return path.join(this.seedDir, "wallets");
  }
  get seedCasesDir() {
    return path.join(this.seedDir, "cases");
  }
  get seedTxJsonl() {
    return path.join(this.seedDir, "transactions.jsonl");
  }
  get seedLinksDir() {
    return path.join(this.seedDir, "links");
  }
}
