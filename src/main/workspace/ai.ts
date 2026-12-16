import { mkdir, readFile, readdir, realpath, rm, stat } from "node:fs/promises";
import path from "node:path";
import { proposalSchema, type Proposal } from "@apollo/engine/schema";
import { EngineHost } from "../engine-host.ts";
import type { VaultRecord } from "../../shared/workspace-records.ts";
import type { WorkspaceAiReview } from "../../shared/workspace.ts";
import { WorkspaceError } from "./http.ts";
import type { WorkspaceManager } from "./manager.ts";
import { putRecords } from "./transfer.ts";

interface Narrative {
  name: string;
  before: string;
  body: string;
}

function splitMarkdown(text: string) {
  const match = /^(---\n[\s\S]*?\n---\n)([\s\S]*)$/.exec(
    text.replaceAll("\r\n", "\n"),
  );
  if (!match) throw new WorkspaceError("INVALID_PROPOSAL", 400);
  return { frontmatter: match[1], body: match[2]?.trimEnd() ?? "" };
}

export class WorkspaceAi {
  private folder: {
    path: string;
    project: string;
    revision: string;
    records: VaultRecord[];
  } | null = null;
  private prepared: { narratives: Narrative[]; proposals: Proposal[] } | null =
    null;

  private readonly workspace: WorkspaceManager;

  constructor(workspace: WorkspaceManager) {
    this.workspace = workspace;
  }

  clear() {
    this.folder = null;
    this.prepared = null;
  }

  async create(parent: string, selection: string[]) {
    const project = this.workspace.status()?.project;
    if (!project) throw new WorkspaceError("SIGN_IN_REQUIRED", 401);
    const { records, revision } = await this.workspace.api<{
      records: VaultRecord[];
      revision: string;
    }>({
      action: "ai.snapshot",
      selection,
    });
    const folder = path.join(
      await realpath(parent),
      `Open Dram AI ${Date.now()}.opendram`,
    );
    await mkdir(folder, { mode: 0o700 });
    const engine = new EngineHost();
    try {
      await putRecords(folder, records);
      const opened = await engine.invoke("vault.open", { path: folder });
      if (!opened.ok) throw new WorkspaceError(opened.code, 409);
      if (this.workspace.status()?.project !== project)
        throw new WorkspaceError("WORKSPACE_SWITCHED", 409);
      this.folder = { path: folder, project, revision, records };
      this.prepared = null;
      return folder;
    } catch (error) {
      await rm(folder, { recursive: true, force: true });
      throw error;
    } finally {
      await engine.stop();
    }
  }

  async review(): Promise<WorkspaceAiReview> {
    const folder = this.folder;
    if (!folder || folder.project !== this.workspace.status()?.project)
      throw new WorkspaceError("AI_FOLDER_REQUIRED", 409);
    const profile = await this.workspace.api<{ revision: string }>({
      action: "profile",
    });
    if (folder.revision !== profile.revision)
      throw new WorkspaceError("WORKSPACE_CHANGED", 409);
    const narratives: Narrative[] = [];
    const changes: WorkspaceAiReview["changes"] = [];
    const proposals: Proposal[] = [];
    const read = async (name: string) => {
      const resolved = await realpath(path.join(folder.path, name));
      if (
        !resolved.startsWith(folder.path + path.sep) ||
        (await stat(resolved)).size > 250_000
      )
        throw new WorkspaceError("INVALID_PROPOSAL", 400);
      return readFile(resolved, "utf8");
    };
    for (const record of folder.records) {
      if (!/^(subjects|wallets|cases)\/[\w-]+\.md$/.test(record.name)) continue;
      const original = splitMarkdown(record.content);
      const current = splitMarkdown(await read(record.name));
      if (original.frontmatter !== current.frontmatter)
        throw new WorkspaceError("AI_FRONTMATTER_CHANGED", 409);
      if (original.body !== current.body) {
        narratives.push({
          name: record.name,
          before: record.content,
          body: current.body,
        });
        changes.push({
          name: record.name,
          before: original.body,
          after: current.body,
        });
      }
    }
    const proposalDir = path.join(folder.path, "proposals");
    const files = await readdir(proposalDir, { withFileTypes: true }).catch(
      () => [],
    );
    for (const file of files) {
      if (!file.isFile() || !/^[\w.-]+\.json$/.test(file.name)) continue;
      const text = await read(`proposals/${file.name}`);
      proposals.push(proposalSchema.parse(JSON.parse(text)));
      changes.push({ name: file.name, before: "", after: text });
    }
    if (changes.length > 100) throw new WorkspaceError("INVALID_PROPOSAL", 400);
    this.prepared = { narratives, proposals };
    return { changes };
  }

  async apply() {
    const folder = this.folder;
    if (
      !folder ||
      folder.project !== this.workspace.status()?.project ||
      !this.prepared
    )
      throw new WorkspaceError("AI_REVIEW_REQUIRED", 409);
    const result = await this.workspace.api<{ applied: number }>({
      action: "ai.apply",
      revision: folder.revision,
      ...this.prepared,
    });
    this.clear();
    return result;
  }
}
