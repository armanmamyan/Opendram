import path from "node:path";
import { z } from "zod";
import { DESK_ROLES, LOCALES, type Locale } from "../schema/enums.ts";
import { ensureDir, writeAtomic } from "../vault/fs.ts";
import { recordTxDocumentExport } from "../vault/tx-events.ts";
import { validate } from "../vault/validate.ts";
import type { Vault } from "../vault/vault.ts";
import {
  buildInstructionModel,
  instructionRow,
  type InstructionStatusKind,
} from "./instruction-model.ts";
import { renderInstructionPdf } from "./instruction-pdf.ts";

/**
 * The customer instruction (Հանձնարարություն): a portrait A4 document for one
 * posted deal transaction, printed from the posted snapshot.
 */
export const instructionInputSchema = z.object({
  txId: z.string().min(1),
  /** Document language; independent of the interface language. */
  language: z.enum(LOCALES).default("hy"),
  /** Stamped by the host (ROLE_STAMPED_OPS); recorded on the export event. */
  actorRole: z.enum(DESK_ROLES).default("owner"),
  /**
   * Record a `document.exported` event after writing the file (default).
   * The desktop passes false when it renders a connected workspace from a
   * throwaway snapshot and records the event on the server instead.
   */
  recordEvent: z.boolean().default(true),
});
export type InstructionInput = z.input<typeof instructionInputSchema>;

export interface InstructionResult {
  path: string;
  txId: string;
  language: Locale;
  /** Number of pages in the written PDF. */
  pages?: number;
  /** Whether the `document.exported` event was recorded. A failure to record
   * never fails the export. */
  recorded?: boolean;
}

/**
 * "instruction-12-hy.pdf": transaction number and language. Void and
 * adjustment rows keep the original's number, so every other state adds the
 * state (and for those rows the id tail) to keep the files apart.
 */
export function instructionFileName(
  txNo: number,
  language: Locale,
  status: { kind: InstructionStatusKind; txId: string } = {
    kind: "current",
    txId: "",
  },
): string {
  const tail = status.txId.slice(-6).toLowerCase();
  const suffix =
    status.kind === "current"
      ? ""
      : status.kind === "void" || status.kind === "correction"
        ? `-${status.kind}-${tail}`
        : `-${status.kind}`;
  return `instruction-${txNo}${suffix}-${language}.pdf`;
}

/**
 * Write the instruction PDF into the vault's exports folder. Read-only on the
 * transaction: it never changes the row and never creates one, so a retry
 * after any failure simply prints the saved record again (same file name,
 * overwritten atomically). On success it records `document.exported`; if
 * that fails the export still succeeds with `recorded: false`.
 */
export async function exportInstructionPdf(
  vault: Vault,
  raw: unknown,
): Promise<InstructionResult> {
  const input = validate(instructionInputSchema, raw);
  const tx = instructionRow(vault, input.txId);
  const model = buildInstructionModel(vault, tx.id, input.language);
  const { bytes, layout } = await renderInstructionPdf(model);
  await ensureDir(vault.paths.exportsDir);
  const file = path.join(
    vault.paths.exportsDir,
    instructionFileName(tx.localNo, input.language, {
      kind: model.status.kind,
      txId: tx.id,
    }),
  );
  await writeAtomic(file, bytes);
  let recorded = false;
  if (input.recordEvent) {
    try {
      await recordTxDocumentExport(vault, {
        txId: tx.id,
        language: input.language,
        actorRole: input.actorRole,
      });
      recorded = true;
    } catch {
      recorded = false;
    }
  }
  return {
    path: file,
    txId: tx.id,
    language: input.language,
    pages: layout.pages,
    recorded,
  };
}
