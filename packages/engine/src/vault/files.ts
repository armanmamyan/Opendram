import path from "node:path";
import { z } from "zod";
import {
  FILE_KINDS,
  fileEntrySchema,
  type FileEntry,
} from "../schema/index.ts";
import { EngineError } from "../protocol/errors.ts";
import { sha256Hex } from "./canonical.ts";
import { ensureDir, exists, fs, removeIfExists, writeAtomic } from "./fs.ts";
import { newId } from "./ids.ts";
import { validate } from "./validate.ts";
import type { Vault } from "./vault.ts";

export const attachFileInputSchema = z.object({
  subjectId: z.string().min(1),
  /** Absolute path to a file the user dropped or picked. */
  path: z.string().min(1),
  kind: z.enum(FILE_KINDS).default("other"),
  /** Optional display name; defaults to the source basename. */
  name: z.string().optional(),
});

export function listFiles(vault: Vault, subjectId: string): FileEntry[] {
  if (!vault.state.subjects.has(subjectId))
    throw new EngineError("NOT_FOUND", {
      field: "subjectId",
      detail: subjectId,
    });
  return vault.state.files.get(subjectId) ?? [];
}

/** Copies the file into subjects/SUB-…/files/ and records it in files.json. */
export async function attachFile(
  vault: Vault,
  raw: unknown,
): Promise<FileEntry> {
  vault.assertWritable();
  const input = validate(attachFileInputSchema, raw);
  const subject = vault.state.subjects.get(input.subjectId);
  if (!subject)
    throw new EngineError("NOT_FOUND", {
      field: "subjectId",
      detail: input.subjectId,
    });
  if (subject.meta.seed)
    throw new EngineError("VALIDATION", {
      field: "subjectId",
      detail: "seed rows are read-only",
    });
  if (!(await exists(input.path)))
    throw new EngineError("FILE_NOT_FOUND", { field: "path" });

  const bytes = await fs.readFile(input.path);
  const sha256 = sha256Hex(bytes);
  const id = newId("file");
  const original = input.name?.trim() || path.basename(input.path);
  const safeName = `${id}${path.extname(original).toLowerCase()}`;
  const dir = vault.paths.subjectFilesDir(input.subjectId);
  await ensureDir(dir);
  await fs.writeFile(path.join(dir, safeName), bytes);

  const entry: FileEntry = fileEntrySchema.parse({
    id,
    name: original,
    kind: input.kind,
    sha256,
    size: bytes.byteLength,
    addedAt: vault.now(),
  });
  const list = [...(vault.state.files.get(input.subjectId) ?? []), entry];
  await writeAtomic(
    vault.paths.subjectFilesJson(input.subjectId),
    JSON.stringify(list, null, 2) + "\n",
  );
  vault.state.files.set(input.subjectId, list);

  await vault.audit("subject.file_attached", "subject", input.subjectId, {
    fileId: id,
    kind: input.kind,
    size: entry.size,
  });
  return entry;
}

export async function removeFile(
  vault: Vault,
  subjectId: string,
  fileId: string,
): Promise<void> {
  vault.assertWritable();
  const list = vault.state.files.get(subjectId) ?? [];
  const entry = list.find((f) => f.id === fileId);
  if (!entry) throw new EngineError("FILE_NOT_FOUND", { field: "fileId" });
  const dir = vault.paths.subjectFilesDir(subjectId);
  for (const name of await fs.readdir(dir).catch(() => [] as string[])) {
    if (name.startsWith(fileId)) await removeIfExists(path.join(dir, name));
  }
  const next = list.filter((f) => f.id !== fileId);
  await writeAtomic(
    vault.paths.subjectFilesJson(subjectId),
    JSON.stringify(next, null, 2) + "\n",
  );
  vault.state.files.set(subjectId, next);
  await vault.audit("subject.file_removed", "subject", subjectId, { fileId });
}

/** Absolute path of a stored file, for the host to open or reveal. */
export async function filePath(
  vault: Vault,
  subjectId: string,
  fileId: string,
): Promise<string> {
  const dir = vault.state.subjects.get(subjectId)?.meta.seed
    ? path.join(vault.paths.seedSubjectsDir, subjectId, "files")
    : vault.paths.subjectFilesDir(subjectId);
  for (const name of await fs.readdir(dir).catch(() => [] as string[])) {
    if (name.startsWith(fileId)) return path.join(dir, name);
  }
  throw new EngineError("FILE_NOT_FOUND", { field: "fileId" });
}
