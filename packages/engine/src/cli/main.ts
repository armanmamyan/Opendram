import path from "node:path";
import { Engine } from "../protocol/engine.ts";
import {
  ROLE_STAMPED_OPS,
  type EngineResult,
  type OpName,
} from "../protocol/ops.ts";

const HELP = `casp-vault — Open Dram command line (same engine as the desktop app)

Usage:
  casp-vault init <parentDir> <name> [--display "Desk name"] [--locale hy|ru|en] [--tz UTC] [--pack GENERIC|AM-2026|EU-MICA-2026|GE-2026|CUSTOM] [--seed]
  casp-vault open <vaultPath> stat
  casp-vault open <vaultPath> subject list [--query q] [--status s]
  casp-vault open <vaultPath> subject get <id>
  casp-vault open <vaultPath> subject upsert '<json>'
  casp-vault open <vaultPath> wallet list | get <id> | upsert '<json>'
  casp-vault open <vaultPath> tx list [--subject id] [--wallet id] [--from ISO] [--to ISO]
  casp-vault open <vaultPath> tx get <id>
  casp-vault open <vaultPath> tx draft '<json>'
  casp-vault open <vaultPath> tx post <draftId> | tx post '<json>'
  casp-vault open <vaultPath> tx void <id> "<reason>"
  casp-vault open <vaultPath> tx adjust <id> '<changes json>' "<reason>"
  casp-vault open <vaultPath> tx verify
  casp-vault open <vaultPath> link subject-wallet <subjectId> <walletId> [role]
  casp-vault open <vaultPath> link unlink-subject-wallet <subjectId> <walletId>
  casp-vault open <vaultPath> link subject-tx <subjectId> <txId> [role]
  casp-vault open <vaultPath> link wallet-tx <walletId> <txId> [side]
  casp-vault open <vaultPath> case list | get <id> | upsert '<json>'
  casp-vault open <vaultPath> file attach <subjectId> <path> [kind]
  casp-vault open <vaultPath> search <q>
  casp-vault open <vaultPath> crosscheck
  casp-vault open <vaultPath> export xlsx|pdf|md [--from ISO] [--to ISO] [--subject id] [--include-seed]
  casp-vault open <vaultPath> seed install | seed remove
  casp-vault open <vaultPath> pack list | pack get | pack set <id> | pack override '<json>'
  casp-vault open <vaultPath> audit [--limit n]
  casp-vault open <vaultPath> invoke <op> '<payload json>' [--role owner|compliance|operator]
  casp-vault version

Output is JSON on stdout. Exit 0 on success, 1 on an engine error (JSON on stderr).
`;

export async function main(argv: string[]): Promise<number> {
  const args = [...argv];
  const cmd = args.shift();
  const engine = new Engine({ actor: "cli" });
  try {
    if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h") {
      process.stdout.write(HELP);
      return 0;
    }
    if (cmd === "version")
      return print(await engine.invoke("engine.version", undefined));
    if (cmd === "init") {
      const parentDir = args.shift();
      const name = args.shift();
      if (!parentDir || !name) return usage();
      const flags = parseFlags(args);
      return print(
        await engine.invoke("vault.create", {
          parentDir: path.resolve(parentDir),
          name,
          displayName: flag(flags, "display"),
          locale: flag(flags, "locale") as "hy" | "ru" | "en" | undefined,
          timezone: flag(flags, "tz"),
          packId: flag(flags, "pack"),
          installSeed: flags.has("seed"),
        }),
      );
    }
    if (cmd === "open") {
      const vaultPath = args.shift();
      if (!vaultPath) return usage();
      const opened = await engine.invoke("vault.open", {
        path: path.resolve(vaultPath),
      });
      if (!opened.ok) return print(opened);
      return await runInVault(engine, args);
    }
    return usage();
  } finally {
    await engine.close();
  }
}

async function runInVault(engine: Engine, args: string[]): Promise<number> {
  const area = args.shift();
  const sub = args[0];
  const flags = parseFlags(args.filter((a) => a.startsWith("--")));
  const positional = args.filter((a) => !a.startsWith("--"));
  const json = (s: string | undefined) => (s ? (JSON.parse(s) as unknown) : {});

  switch (area) {
    case "stat":
      return print(await engine.invoke("vault.stat", undefined));
    case "subject":
      if (sub === "list")
        return print(
          await engine.invoke("subject.list", {
            query: flag(flags, "query"),
            status: flag(flags, "status") as never,
          }),
        );
      if (sub === "get")
        return print(
          await engine.invoke("subject.get", { id: need(positional[1]) }),
        );
      if (sub === "upsert")
        return print(
          await engine.invoke("subject.upsert", {
            subject: json(positional[1]),
          }),
        );
      return usage();
    case "wallet":
      if (sub === "list")
        return print(
          await engine.invoke("wallet.list", { query: flag(flags, "query") }),
        );
      if (sub === "get")
        return print(
          await engine.invoke("wallet.get", { id: need(positional[1]) }),
        );
      if (sub === "upsert")
        return print(
          await engine.invoke("wallet.upsert", { wallet: json(positional[1]) }),
        );
      return usage();
    case "tx":
      if (sub === "list")
        return print(
          await engine.invoke("tx.list", {
            subjectId: flag(flags, "subject"),
            walletId: flag(flags, "wallet"),
            from: flag(flags, "from"),
            to: flag(flags, "to"),
            status: (flag(flags, "status") as never) ?? "all",
          }),
        );
      if (sub === "get")
        return print(
          await engine.invoke("tx.get", { id: need(positional[1]) }),
        );
      if (sub === "draft")
        return print(
          await engine.invoke("tx.draft.save", { tx: json(positional[1]) }),
        );
      if (sub === "post") {
        const arg = need(positional[1]);
        return print(
          await engine.invoke(
            "tx.post",
            arg.trim().startsWith("{") ? { tx: json(arg) } : { id: arg },
          ),
        );
      }
      if (sub === "void")
        return print(
          await engine.invoke("tx.void", {
            id: need(positional[1]),
            reason: need(positional[2]),
          }),
        );
      if (sub === "adjust")
        return print(
          await engine.invoke("tx.adjust", {
            id: need(positional[1]),
            changes: json(positional[2]),
            reason: need(positional[3]),
          }),
        );
      if (sub === "verify")
        return print(await engine.invoke("tx.chain.verify", undefined));
      return usage();
    case "link":
      if (sub === "subject-wallet")
        return print(
          await engine.invoke("link.subjectWallet.set", {
            subjectId: need(positional[1]),
            walletId: need(positional[2]),
            role: positional[3],
          }),
        );
      if (sub === "unlink-subject-wallet")
        return print(
          await engine.invoke("link.subjectWallet.remove", {
            subjectId: need(positional[1]),
            walletId: need(positional[2]),
          }),
        );
      if (sub === "subject-tx")
        return print(
          await engine.invoke("link.subjectTx.set", {
            subjectId: need(positional[1]),
            txId: need(positional[2]),
            role: positional[3],
          }),
        );
      if (sub === "wallet-tx")
        return print(
          await engine.invoke("link.walletTx.set", {
            walletId: need(positional[1]),
            txId: need(positional[2]),
            side: positional[3],
          }),
        );
      return usage();
    case "case":
      if (sub === "list") return print(await engine.invoke("case.list", {}));
      if (sub === "get")
        return print(
          await engine.invoke("case.get", { id: need(positional[1]) }),
        );
      if (sub === "upsert")
        return print(
          await engine.invoke("case.upsert", { case: json(positional[1]) }),
        );
      return usage();
    case "file":
      if (sub === "attach")
        return print(
          await engine.invoke("subject.attachFile", {
            subjectId: need(positional[1]),
            path: path.resolve(need(positional[2])),
            kind: positional[3],
          }),
        );
      return usage();
    case "search":
      return print(await engine.invoke("search", { q: need(positional[0]) }));
    case "crosscheck":
      return print(await engine.invoke("crosscheck.list", undefined));
    case "export": {
      const scope = {
        from: flag(flags, "from"),
        to: flag(flags, "to"),
        subjectId: flag(flags, "subject"),
        includeSeed: flags.has("include-seed"),
      };
      if (sub === "xlsx")
        return print(await engine.invoke("export.xlsx", { scope }));
      if (sub === "pdf")
        return print(await engine.invoke("export.pdf", { scope }));
      if (sub === "md")
        return print(await engine.invoke("export.md", { scope }));
      return usage();
    }
    case "seed":
      if (sub === "install")
        return print(await engine.invoke("seed.install", undefined));
      if (sub === "remove")
        return print(await engine.invoke("seed.remove", undefined));
      return usage();
    case "pack":
      if (sub === "list")
        return print(await engine.invoke("pack.list", undefined));
      if (sub === "get")
        return print(await engine.invoke("pack.get", undefined));
      if (sub === "set")
        return print(
          await engine.invoke("pack.set", { id: need(positional[1]) }),
        );
      if (sub === "override")
        return print(
          await engine.invoke("pack.override", json(positional[1]) as never),
        );
      return usage();
    case "audit":
      return print(
        await engine.invoke("audit.list", {
          limit: Number(flag(flags, "limit") ?? 50),
        }),
      );
    case "invoke": {
      const op = need(positional[0]) as OpName;
      const payload = json(positional[1]);
      // KYC decisions and bookings record who acted; default to the owner.
      const stamped =
        ROLE_STAMPED_OPS.has(op) && payload && typeof payload === "object"
          ? { ...payload, actorRole: flag(flags, "role") ?? "owner" }
          : payload;
      return print(await engine.invoke(op, stamped as never));
    }
    default:
      return usage();
  }
}

function print(result: EngineResult<unknown>): number {
  if (result.ok) {
    process.stdout.write(JSON.stringify(result.data, null, 2) + "\n");
    return 0;
  }
  process.stderr.write(JSON.stringify(result, null, 2) + "\n");
  return 1;
}

function usage(): number {
  process.stderr.write(HELP);
  return 2;
}

function need(v: string | undefined): string {
  if (!v) throw new Error("missing argument");
  return v;
}

function parseFlags(args: string[]): Map<string, string | true> {
  const flags = new Map<string, string | true>();
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (!a.startsWith("--")) continue;
    const key = a.slice(2);
    const next = args[i + 1];
    if (next && !next.startsWith("--")) {
      flags.set(key, next);
      args.splice(i + 1, 1);
    } else flags.set(key, true);
  }
  return flags;
}

function flag(
  flags: Map<string, string | true>,
  key: string,
): string | undefined {
  const v = flags.get(key);
  return typeof v === "string" ? v : undefined;
}
