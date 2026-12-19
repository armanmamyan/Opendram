import { Input } from "./controls";
import { useEffect, useState } from "react";
import { useI18n } from "@apollo/kit";
import {
  SUBJECT_TX_ROLES,
  SUBJECT_WALLET_ROLES,
  WALLET_TX_SIDES,
} from "@apollo/engine/schema";
import type { SubjectListItem, WalletListItem } from "@apollo/engine";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { call, invoke } from "../lib/casp";
import { EnumSelect, ErrorBanner, Field, failureOf, useLocale } from "./bits";
import type { EngineFailure } from "@apollo/engine/protocol";
import { enumLabel } from "../i18n";
import { shortAddress } from "../lib/format";

export type AttachMode =
  | { kind: "walletToSubject"; subjectId: string }
  | { kind: "subjectToWallet"; walletId: string }
  | { kind: "subjectToTx"; txId: string }
  | { kind: "walletToTx"; txId: string };

/**
 * One picker for all four manual attach flows from the spec (§4.3 "UI must
 * also allow manual attach/detach with an audit event"). Typeahead over the
 * engine's list ops; "create inline" for wallets.
 */
export function AttachModal({
  mode,
  onClose,
  onDone,
}: {
  mode: AttachMode | null;
  onClose: () => void;
  onDone?: () => void;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const [q, setQ] = useState("");
  const [subjects, setSubjects] = useState<SubjectListItem[]>([]);
  const [wallets, setWallets] = useState<WalletListItem[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [role, setRole] = useState<string>("owner");
  const [side, setSide] = useState<string>("related");
  const [failure, setFailure] = useState<EngineFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const [inlineAddress, setInlineAddress] = useState("");
  const [inlineChain, setInlineChain] = useState<
    "bitcoin" | "ethereum" | "tron" | "solana" | "other"
  >("bitcoin");

  const wantsSubject =
    mode?.kind === "subjectToWallet" || mode?.kind === "subjectToTx";
  const wantsWallet =
    mode?.kind === "walletToSubject" || mode?.kind === "walletToTx";

  useEffect(() => {
    if (!mode) return;
    setQ("");
    setPicked(null);
    setFailure(null);
    setRole(mode.kind === "subjectToTx" ? "customer" : "owner");
    setSide("related");
  }, [mode]);

  useEffect(() => {
    if (!mode) return;
    let cancelled = false;
    (async () => {
      if (wantsSubject) {
        const r = await invoke("subject.list", { query: q, limit: 30 });
        if (!cancelled && r.ok) setSubjects(r.data);
      } else {
        // An organization wallet cannot be attached to a customer.
        const r = await invoke("wallet.list", {
          query: q,
          limit: 30,
          excludeOrganization: mode.kind === "walletToSubject",
        });
        if (!cancelled && r.ok) setWallets(r.data);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mode, q, wantsSubject]);

  if (!mode) return null;

  const title =
    mode.kind === "walletToSubject"
      ? t("attach.walletToSubject")
      : mode.kind === "subjectToWallet"
        ? t("attach.subjectToWallet")
        : mode.kind === "subjectToTx"
          ? t("attach.subjectToTx")
          : t("attach.walletToTx");

  async function submit() {
    setBusy(true);
    setFailure(null);
    try {
      let targetId = picked;
      if (wantsWallet && !targetId && inlineAddress.trim()) {
        const created = await call("wallet.upsert", {
          wallet: { chain: inlineChain, address: inlineAddress.trim() },
        });
        targetId = created.meta.id;
      }
      if (!targetId) throw new Error(t("common.required"));
      switch (mode!.kind) {
        case "walletToSubject":
          await call("link.subjectWallet.set", {
            subjectId: mode!.subjectId,
            walletId: targetId,
            role,
          });
          break;
        case "subjectToWallet":
          await call("link.subjectWallet.set", {
            subjectId: targetId,
            walletId: mode!.walletId,
            role,
          });
          break;
        case "subjectToTx":
          await call("link.subjectTx.set", {
            subjectId: targetId,
            txId: mode!.txId,
            role,
          });
          break;
        case "walletToTx":
          await call("link.walletTx.set", {
            walletId: targetId,
            txId: mode!.txId,
            side,
          });
          break;
      }
      onDone?.();
      onClose();
    } catch (err) {
      setFailure(
        failureOf(err) ?? {
          ok: false,
          code: "INTERNAL",
          field: null,
          messageHy: String(err),
          messageRu: String(err),
          messageEn: err instanceof Error ? err.message : String(err),
        },
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{t("attach.search")}</DialogDescription>
        </DialogHeader>
        <Input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("common.search")}
          className="h-8"
        />
        <ul
          className="border-border max-h-64 divide-y overflow-auto rounded-md border"
          role="listbox"
        >
          {wantsSubject
            ? subjects.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={picked === s.id}
                    onClick={() => setPicked(s.id)}
                    className={`hover:bg-accent/40 flex w-full items-center justify-between px-3 py-2 text-left text-sm ${picked === s.id ? "bg-accent/60" : ""}`}
                  >
                    <span>
                      <span className="num text-muted-foreground mr-2">
                        #{s.localNo}
                      </span>
                      {s.displayName}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {enumLabel(s.kycStatus, locale)}
                    </span>
                  </button>
                </li>
              ))
            : wallets.map((w) => (
                <li key={w.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={picked === w.id}
                    onClick={() => setPicked(w.id)}
                    className={`hover:bg-accent/40 flex w-full items-center justify-between px-3 py-2 text-left text-sm ${picked === w.id ? "bg-accent/60" : ""}`}
                  >
                    <span>
                      <span className="num text-muted-foreground mr-2">
                        #{w.localNo}
                      </span>
                      {w.label || shortAddress(w.address)}
                    </span>
                    <span className="mono text-muted-foreground text-xs">
                      {enumLabel(w.chain, locale)} · {shortAddress(w.address)}
                    </span>
                  </button>
                </li>
              ))}
          {(wantsSubject ? subjects : wallets).length === 0 ? (
            <li className="text-muted-foreground px-3 py-4 text-center text-sm">
              {t("common.noResults")}
            </li>
          ) : null}
        </ul>
        {wantsWallet ? (
          <div className="grid grid-cols-[120px_1fr] gap-2">
            <Field label={t("wallets.form.chain")}>
              <EnumSelect
                value={inlineChain}
                values={
                  ["bitcoin", "ethereum", "tron", "solana", "other"] as const
                }
                onChange={(v) => v && setInlineChain(v)}
                locale={locale}
              />
            </Field>
            <Field
              label={t("subjects.wallets.createInline")}
              hint={t("wallets.form.addressHint")}
            >
              <Input
                value={inlineAddress}
                onChange={(e) => {
                  setInlineAddress(e.target.value);
                  setPicked(null);
                }}
                placeholder="bc1q… / 0x… / T…"
                className="mono h-8"
              />
            </Field>
          </div>
        ) : null}
        {mode.kind === "walletToTx" ? (
          <Field label={t("attach.side")}>
            <EnumSelect
              value={side}
              values={WALLET_TX_SIDES}
              onChange={(v) => v && setSide(v)}
              locale={locale}
            />
          </Field>
        ) : (
          <Field label={t("attach.role")}>
            <EnumSelect
              value={role}
              values={
                mode.kind === "subjectToTx"
                  ? SUBJECT_TX_ROLES
                  : SUBJECT_WALLET_ROLES
              }
              onChange={(v) => v && setRole(v)}
              locale={locale}
            />
          </Field>
        )}
        <ErrorBanner failure={failure} />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button
            onClick={() => void submit()}
            disabled={
              busy || (!picked && !(wantsWallet && inlineAddress.trim()))
            }
          >
            {t("common.attach")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
