import { createHash } from "node:crypto";
import {
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import {
  isVaultRecord,
  type VaultRecord,
} from "../../shared/workspace-records.ts";
import { fileEntrySchema } from "@apollo/engine/schema";
import { WorkspaceError } from "./http.ts";
import type { WorkspaceArtifacts } from "./artifacts.ts";
import type { WorkspaceManager } from "./manager.ts";

const fileLimit = 50 * 1024 * 1024;

export async function collectRecords(
  root: string,
  directory = "",
): Promise<VaultRecord[]> {
  const records: VaultRecord[] = [];
  for (const entry of await readdir(path.join(root, directory), {
    withFileTypes: true,
  })) {
    const name = directory ? `${directory}/${entry.name}` : entry.name;
    if (
      entry.isDirectory() &&
      /^(config|subjects|wallets|cases|transactions|orders|links|kyc|kyt|risk|rates|audit)(\/|$)/.test(
        name,
      )
    )
      records.push(...(await collectRecords(root, name)));
    if (
      entry.isFile() &&
      name !== "subjects/AGENTS.md" &&
      isVaultRecord(name)
    ) {
      const target = path.join(root, name);
      if ((await lstat(target)).size > 8_000_000)
        throw new WorkspaceError("IMPORT_RECORD_TOO_LARGE", 413);
      records.push({ name, content: await readFile(target, "utf8") });
    }
  }
  return records;
}

export async function putRecords(folder: string, records: VaultRecord[]) {
  for (const record of records) {
    if (!isVaultRecord(record.name))
      throw new WorkspaceError("INVALID_STORED_RECORD", 500);
    const target = path.join(folder, record.name);
    await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
    await writeFile(target, record.content, { mode: 0o600 });
  }
}

async function collectFiles(root: string, records: VaultRecord[]) {
  const entries: {
    subjectId: string;
    fileId: string;
    path: string;
    hash: string;
    size: number;
  }[] = [];
  for (const record of records) {
    const match = /^subjects\/([\w-]+)\/files\.json$/.exec(record.name);
    if (!match?.[1]) continue;
    const subjectId = match[1];
    const directory = path.join(root, "subjects", subjectId, "files");
    const files = JSON.parse(record.content);
    if (!Array.isArray(files))
      throw new WorkspaceError("INVALID_FILE_MANIFEST", 400);
    for (const raw of files) {
      const file = fileEntrySchema.parse(raw);
      const listed = (await readdir(directory, { withFileTypes: true })).filter(
        (item) =>
          item.isFile() &&
          (item.name === file.id || item.name.startsWith(`${file.id}.`)),
      );
      if (listed.length !== 1) throw new WorkspaceError("FILE_NOT_FOUND", 400);
      const filePath = await realpath(path.join(directory, listed[0]!.name));
      if (!filePath.startsWith(root + path.sep))
        throw new WorkspaceError("FILE_NOT_FOUND", 400);
      const info = await lstat(filePath);
      if (info.size !== file.size || info.size > fileLimit)
        throw new WorkspaceError("EVIDENCE_HASH_MISMATCH", 409);
      const bytes = await readFile(filePath);
      if (createHash("sha256").update(bytes).digest("hex") !== file.sha256)
        throw new WorkspaceError("EVIDENCE_HASH_MISMATCH", 409);
      entries.push({
        subjectId,
        fileId: file.id,
        path: filePath,
        hash: file.sha256,
        size: file.size,
      });
    }
  }
  return entries;
}

export async function importVault(workspace: WorkspaceManager, folder: string) {
  const root = await realpath(folder);
  const records = (await collectRecords(root)).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  );
  if (!records.some((item) => item.name === "vault.yaml"))
    throw new WorkspaceError("VAULT_NOT_FOUND", 404);
  const files = await collectFiles(root, records);
  const manifest = createHash("sha256")
    .update(JSON.stringify(records.map(({ name, content }) => [name, content])))
    .digest("hex");
  const { id, complete } = await workspace.api<{
    id: string;
    complete: boolean;
  }>({
    action: "import.begin",
    manifest,
    count: records.length,
  });
  if (complete) return;
  let batch: VaultRecord[] = [];
  let length = 0;
  for (const record of records) {
    if (
      batch.length &&
      (length + record.content.length > 512_000 || batch.length >= 50)
    ) {
      await workspace.api({ action: "import.records", id, records: batch });
      batch = [];
      length = 0;
    }
    batch.push(record);
    length += record.content.length;
  }
  if (batch.length)
    await workspace.api({ action: "import.records", id, records: batch });
  for (const file of files) {
    const base = { id, subjectId: file.subjectId, fileId: file.fileId };
    const reservation = await workspace.api<{
      objectId: string;
      complete: boolean;
    }>({ action: "import.reserve", ...base });
    if (reservation.complete) continue;
    const bytes = await readFile(file.path);
    if (
      bytes.length !== file.size ||
      createHash("sha256").update(bytes).digest("hex") !== file.hash
    )
      throw new WorkspaceError("EVIDENCE_HASH_MISMATCH", 409);
    await workspace
      .storage(reservation.objectId, {
        method: "POST",
        body: new Uint8Array(bytes),
        headers: {
          "content-type": "application/octet-stream",
          "x-upsert": "false",
          "cache-control": "no-store",
        },
      })
      .catch((error) => {
        // The first upload may have completed before the connection dropped.
        if (
          !(error instanceof WorkspaceError) ||
          ![400, 409].includes(error.status)
        )
          throw error;
      });
    await workspace.api({ action: "import.file", ...base });
  }
  const currentRecords = (await collectRecords(root)).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  );
  const currentManifest = createHash("sha256")
    .update(
      JSON.stringify(
        currentRecords.map(({ name, content }) => [name, content]),
      ),
    )
    .digest("hex");
  if (manifest !== currentManifest)
    throw new WorkspaceError("IMPORT_SOURCE_CHANGED", 409);
  await workspace.api({ action: "import.finish", id });
}

export async function backupVault(
  workspace: WorkspaceManager,
  artifacts: WorkspaceArtifacts,
  parent: string,
) {
  const backup = await workspace.api<{
    records: VaultRecord[];
    revision: string;
    files: { subjectId: string; fileId: string }[];
  }>({ action: "backup" });
  const stamp = new Date().toISOString().replace(/[^0-9]/g, "");
  const destination = path.join(parent, `Open Dram backup ${stamp}.opendram`);
  const staging = await mkdtemp(path.join(parent, ".opendram-backup-"));
  try {
    await putRecords(staging, backup.records);
    for (const { subjectId, fileId } of backup.files) {
      if (!/^[\w-]+$/.test(subjectId) || !/^[\w-]+$/.test(fileId))
        throw new WorkspaceError("INVALID_STORED_RECORD", 500);
      await artifacts.downloadTo(
        subjectId,
        fileId,
        path.join(staging, "subjects", subjectId, "files", fileId),
      );
    }
    await collectFiles(staging, backup.records);
    if (
      (await workspace.api<{ revision: string }>({ action: "profile" }))
        .revision !== backup.revision
    )
      throw new WorkspaceError("WORKSPACE_CHANGED", 409);
    await rename(staging, destination);
    return destination;
  } catch (error) {
    await rm(staging, { recursive: true, force: true });
    throw error;
  }
}
