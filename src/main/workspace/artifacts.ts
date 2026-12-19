import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { FileEntry } from "@apollo/engine/schema";
import type { OpName, OpPayload } from "@apollo/engine/protocol";
import { EngineHost } from "../engine-host.ts";
import {
  isVaultRecord,
  type VaultRecord,
} from "../../shared/workspace-records.ts";
import { WorkspaceError } from "./http.ts";
import type { WorkspaceManager } from "./manager.ts";

export const reportOps = new Set<OpName>([
  "export.xlsx",
  "export.pdf",
  "export.md",
  "export.dossierPdf",
  "export.instructionPdf",
]);
const maxFileSize = 50 * 1024 * 1024;

export class WorkspaceArtifacts {
  private directories = new Set<string>();
  private reports = new Map<string, boolean>();
  private picked = new Map<string, number>();

  private readonly manager: WorkspaceManager;

  constructor(manager: WorkspaceManager) {
    this.manager = manager;
  }

  remember(paths: string[]) {
    for (const file of paths) this.picked.set(file, Date.now());
  }

  clear() {
    const directories = [...this.directories];
    this.directories.clear();
    this.reports.clear();
    this.picked.clear();
    for (const dir of directories)
      void rm(dir, { recursive: true, force: true }).catch(() => {});
  }

  private async temporary() {
    const dir = await realpath(
      await mkdtemp(path.join(tmpdir(), "opendram-workspace-")),
    );
    this.directories.add(dir);
    return dir;
  }

  async allowedPath(raw: string) {
    const target = await realpath(raw).catch(() => null);
    if (
      !target ||
      (!this.reports.has(target) &&
        ![...this.directories].some((dir) => target.startsWith(dir + path.sep)))
    )
      return null;
    const profile = await this.manager.api<{ role: string }>({
      action: "profile",
    });
    return this.reports.get(target) === false || profile.role !== "operator"
      ? target
      : null;
  }

  async attach(payload: OpPayload<"subject.attachFile">) {
    const picked = this.picked.get(payload.path);
    if (!picked || picked + 600_000 < Date.now())
      throw new WorkspaceError("CHOOSE_EVIDENCE_FILE", 400);
    const file = await stat(payload.path);
    if (!file.isFile() || file.size > maxFileSize)
      throw new WorkspaceError("FILE_TOO_LARGE", 400);
    const bytes = await readFile(payload.path);
    if (bytes.byteLength > maxFileSize)
      throw new WorkspaceError("FILE_TOO_LARGE", 400);
    const { objectId } = await this.manager.api<{ objectId: string }>({
      action: "evidence.reserve",
      subjectId: payload.subjectId,
    });
    await this.manager.storage(objectId, {
      method: "POST",
      body: new Uint8Array(bytes),
      headers: {
        "content-type": "application/octet-stream",
        "x-upsert": "false",
        "cache-control": "no-store",
      },
    });
    const attached = await this.manager.api<FileEntry>({
      action: "evidence.finish",
      subjectId: payload.subjectId,
      objectId,
      kind: payload.kind,
      name: payload.name ?? path.basename(payload.path),
      sha256: createHash("sha256").update(bytes).digest("hex"),
      size: bytes.byteLength,
    });
    this.picked.delete(payload.path);
    return { ok: true, data: attached };
  }

  async downloadTo(subjectId: string, fileId: string, destination: string) {
    const { objectId } = await this.manager.api<{ objectId: string }>({
      action: "evidence.locate",
      subjectId,
      fileId,
    });
    const response = await this.manager.storage(objectId);
    if (!response.body)
      throw new WorkspaceError("EVIDENCE_TRANSFER_FAILED", 502);
    await mkdir(path.dirname(destination), { recursive: true });
    await pipeline(
      Readable.fromWeb(response.body as never),
      createWriteStream(destination, { mode: 0o600 }),
    );
  }

  async filePath(payload: OpPayload<"subject.files.path">) {
    const { subjectId, fileId } = payload;
    const files = (await this.manager.invoke("subject.files.list", {
      subjectId,
    })) as { ok: boolean; data?: FileEntry[] };
    const file = files.data?.find((item) => item.id === fileId);
    if (!file) throw new WorkspaceError("FILE_NOT_FOUND", 404);
    const dir = await this.temporary();
    const basename = path
      .basename(file.name)
      .replace(/[\\/:*?"<>|\p{Cc}]/gu, "_");
    const destination = path.join(
      dir,
      basename === "." || basename === ".." || !basename ? fileId : basename,
    );
    await this.downloadTo(subjectId, fileId, destination);
    return { ok: true, data: { path: destination } };
  }

  /** `document.exported` on the server; resolves false instead of throwing. */
  private async recordInstruction(data: { txId: string; language: string }) {
    try {
      const response = (await this.manager.invoke("tx.document.exported", {
        txId: data.txId,
        language: data.language,
      } as OpPayload<"tx.document.exported">)) as { ok?: boolean };
      return response?.ok === true;
    } catch {
      return false;
    }
  }

  async report(
    op: OpName,
    payload: unknown,
    chooseDestination: (name: string) => Promise<string | undefined>,
  ) {
    const { records } = await this.manager.api<{ records: VaultRecord[] }>({
      action: "snapshot",
      kind: op,
    });
    const dir = await this.temporary();
    const folder = path.join(dir, "report.opendram");
    const engine = new EngineHost();
    try {
      for (const record of records) {
        if (!isVaultRecord(record.name))
          throw new WorkspaceError("INVALID_STORED_RECORD", 500);
        const target = path.join(folder, record.name);
        await mkdir(path.dirname(target), { recursive: true });
        await writeFile(target, record.content, { mode: 0o600 });
      }
      let input = payload;
      if (op === "export.instructionPdf") {
        const { txId, language } = (payload ?? {}) as Partial<
          OpPayload<"export.instructionPdf">
        >;
        if (typeof txId !== "string" || !/^[\w-]+$/.test(txId))
          throw new WorkspaceError("INVALID_ID", 400);
        // The throwaway snapshot engine renders only; the server records the
        // export event below so it lands in the shared ledger.
        input = { txId, language, recordEvent: false };
      }
      if (op === "export.dossierPdf") {
        const { subjectId, fileIds } =
          payload as OpPayload<"export.dossierPdf">;
        if (
          !/^[\w-]+$/.test(subjectId) ||
          fileIds?.some((id) => !/^[\w-]+$/.test(id))
        )
          throw new WorkspaceError("INVALID_ID", 400);
        for (const id of fileIds ?? [])
          await this.downloadTo(
            subjectId,
            id,
            path.join(folder, "subjects", subjectId, "files", id),
          );
      }
      const opened = await engine.invoke("vault.open", { path: folder });
      if (!opened.ok) return opened;
      const result = await engine.invoke(op, input as never);
      if (!result.ok) return result;
      const output = (result.data as { path: string }).path;
      const destination = path.join(dir, path.basename(output));
      await rename(output, destination);
      this.reports.set(destination, op === "export.dossierPdf");
      // Recorded once per successful render, while the save dialog is open.
      // Never rejects: a failure to record must not fail or repeat the export.
      const recording =
        op === "export.instructionPdf"
          ? this.recordInstruction(
              result.data as { txId: string; language: string },
            )
          : null;
      const saved = await chooseDestination(path.basename(output));
      if (saved) {
        const profile = await this.manager.api<{ role: string }>({
          action: "profile",
        });
        if (
          !this.reports.has(destination) ||
          (op === "export.dossierPdf" && profile.role === "operator")
        )
          throw new WorkspaceError("WORKSPACE_SWITCHED", 409);
        await copyFile(destination, saved);
        this.reports.set(await realpath(saved), op === "export.dossierPdf");
      }
      const recorded = recording ? await recording : undefined;
      return {
        ok: true,
        data: {
          ...(result.data as object),
          path: saved ?? destination,
          ...(recording ? { recorded } : {}),
        },
      };
    } finally {
      await engine.stop();
      await rm(folder, { recursive: true, force: true });
    }
  }
}
