import { useEffect, useRef, useState } from "react";
import { useI18n } from "@apollo/kit";
import type { EngineFailure } from "@apollo/engine/protocol";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "../../components/controls";
import {
  ErrorBanner,
  Field,
  SectionTitle,
  failureOf,
} from "../../components/bits";
import { call } from "../../lib/casp";
import { useApp } from "../../lib/store";
import { useNavigationGuard } from "../../lib/router";

interface AccountRow {
  /** Kept for existing accounts: deals refer to it. New rows get one on save. */
  id?: string;
  key: string;
  label: string;
  bank: string;
  account: string;
  ccy: string;
}

interface CompanyForm {
  address: string;
  taxId: string;
  registrationNumber: string;
  phone: string;
  email: string;
  accounts: AccountRow[];
}

const TEXT_FIELDS = [
  "address",
  "taxId",
  "registrationNumber",
  "phone",
  "email",
] as const;

/**
 * Company details printed on customer instructions and the company accounts
 * offered as settlement destinations on customer transactions.
 */
export function CompanyDetailsSection() {
  const { t } = useI18n();
  const { vault, refreshVault } = useApp();
  const org = vault?.org;
  const [form, setForm] = useState<CompanyForm | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState<EngineFailure | null>(null);
  const allowNavigation = useNavigationGuard(dirty);
  const nextKey = useRef(0);
  const focusKey = useRef<string | null>(null);

  // Follow the vault until the operator starts editing.
  useEffect(() => {
    if (!org || dirty) return;
    setForm({
      address: org.address ?? "",
      taxId: org.taxId ?? "",
      registrationNumber: org.registrationNumber ?? "",
      phone: org.phone ?? "",
      email: org.email ?? "",
      accounts: (org.companyAccounts ?? []).map((a) => ({
        ...a,
        key: a.id,
      })),
    });
  }, [org, dirty]);
  useEffect(() => {
    if (!focusKey.current) return;
    document.getElementById(`co-acc-${focusKey.current}-label`)?.focus();
    focusKey.current = null;
  });

  if (!form) return null;
  const edit = (next: CompanyForm) => {
    setDirty(true);
    setSaved(false);
    setForm(next);
  };
  const editAccount = (key: string, patch: Partial<AccountRow>) =>
    edit({
      ...form,
      accounts: form.accounts.map((a) =>
        a.key === key ? { ...a, ...patch } : a,
      ),
    });

  async function save() {
    if (!form || busy) return;
    setBusy(true);
    setFailure(null);
    try {
      await call("org.update", {
        address: form.address.trim(),
        taxId: form.taxId.trim(),
        registrationNumber: form.registrationNumber.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        companyAccounts: form.accounts.map((a) => ({
          ...(a.id ? { id: a.id } : {}),
          label: a.label.trim(),
          bank: a.bank.trim(),
          account: a.account.trim(),
          ccy: a.ccy.trim().toUpperCase(),
        })),
      });
      allowNavigation();
      setDirty(false);
      await refreshVault();
      setSaved(true);
    } catch (err) {
      setFailure(failureOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="company">
      <SectionTitle>{t("deal.company.title")}</SectionTitle>
      <p className="text-muted-foreground mb-2 text-xs">
        {t("deal.company.hint")}
      </p>
      <div className="border-border bg-card space-y-4 rounded-md border p-4">
        <div className="grid grid-cols-2 gap-3">
          {TEXT_FIELDS.map((k) => (
            <Field
              key={k}
              label={t(`deal.company.${k}`)}
              htmlFor={`co-${k}`}
              className={k === "address" ? "col-span-2" : undefined}
            >
              <Input
                id={`co-${k}`}
                type={k === "email" ? "email" : k === "phone" ? "tel" : "text"}
                disabled={busy}
                value={form[k]}
                onChange={(e) => edit({ ...form, [k]: e.target.value })}
                className="h-8"
              />
            </Field>
          ))}
        </div>
        <div className="space-y-2">
          <h4 className="text-sm font-semibold">
            {t("deal.company.accounts")}
          </h4>
          <p className="text-muted-foreground text-xs">
            {t("deal.company.accountsHint")}
          </p>
          {form.accounts.length === 0 ? (
            <p className="text-muted-foreground text-xs">
              {t("deal.company.noAccounts")}
            </p>
          ) : null}
          <ul className="space-y-2">
            {form.accounts.map((a, i) => {
              const id = `co-acc-${a.key}`;
              const n = i + 1;
              return (
                <li
                  key={a.key}
                  aria-label={t("deal.company.accountN", { n })}
                  className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)_4.5rem_auto] items-end gap-2"
                >
                  <Field
                    label={t("deal.company.label")}
                    htmlFor={`${id}-label`}
                  >
                    <Input
                      id={`${id}-label`}
                      value={a.label}
                      disabled={busy}
                      onChange={(e) =>
                        editAccount(a.key, { label: e.target.value })
                      }
                      className="h-8"
                    />
                  </Field>
                  <Field label={t("deal.company.bank")} htmlFor={`${id}-bank`}>
                    <Input
                      id={`${id}-bank`}
                      value={a.bank}
                      disabled={busy}
                      onChange={(e) =>
                        editAccount(a.key, { bank: e.target.value })
                      }
                      className="h-8"
                    />
                  </Field>
                  <Field
                    label={t("deal.company.account")}
                    htmlFor={`${id}-account`}
                  >
                    <Input
                      id={`${id}-account`}
                      value={a.account}
                      disabled={busy}
                      onChange={(e) =>
                        editAccount(a.key, { account: e.target.value })
                      }
                      className="mono h-8"
                      spellCheck={false}
                    />
                  </Field>
                  <Field label={t("deal.company.ccy")} htmlFor={`${id}-ccy`}>
                    <Input
                      id={`${id}-ccy`}
                      value={a.ccy}
                      disabled={busy}
                      maxLength={3}
                      onChange={(e) =>
                        editAccount(a.key, {
                          ccy: e.target.value.toUpperCase(),
                        })
                      }
                      className="mono h-8"
                    />
                  </Field>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2"
                    disabled={busy}
                    aria-label={t("deal.company.removeAccount", { n })}
                    title={t("deal.company.removeAccount", { n })}
                    onClick={() =>
                      edit({
                        ...form,
                        accounts: form.accounts.filter((x) => x.key !== a.key),
                      })
                    }
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </Button>
                </li>
              );
            })}
          </ul>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => {
              const key = `new-${nextKey.current++}`;
              focusKey.current = key;
              edit({
                ...form,
                accounts: [
                  ...form.accounts,
                  { key, label: "", bank: "", account: "", ccy: "AMD" },
                ],
              });
            }}
          >
            <Plus aria-hidden /> {t("deal.company.addAccount")}
          </Button>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-end gap-3">
        <ErrorBanner failure={failure} />
        {saved && !dirty ? (
          <span className="text-success text-xs">{t("common.done")}</span>
        ) : null}
        <Button disabled={!dirty || busy} onClick={() => void save()}>
          {t("common.save")}
        </Button>
      </div>
    </section>
  );
}
