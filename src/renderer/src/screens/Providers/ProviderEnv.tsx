import { useEffect, useState } from "react";
import { useI18n } from "@apollo/kit";
import { Eye, EyeOff, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { looksSecret, type AiEnvVar } from "../../../../shared/ai";
import { Input } from "../../components/controls";

/** Variables passed to the tool. Hidden values never come back to the page. */
export function ProviderEnv({
  env,
  onSave,
}: {
  env: AiEnvVar[];
  onSave: (env: AiEnvVar[]) => Promise<boolean>;
}) {
  const { t } = useI18n();
  const saved = JSON.stringify(env);
  const [rows, setRows] = useState(env);
  useEffect(() => setRows(JSON.parse(saved) as AiEnvVar[]), [saved]);
  const dirty = JSON.stringify(rows) !== saved;
  const set = (at: number, patch: Partial<AiEnvVar>) =>
    setRows((all) => all.map((v, i) => (i === at ? { ...v, ...patch } : v)));

  return (
    <div className="grid gap-3">
      <div className="flex items-start justify-between gap-4">
        <div className="grid gap-1">
          <p className="text-sm font-medium">{t("ai.env.variables")}</p>
          <p className="text-muted-foreground text-xs">{t("ai.env.hint")}</p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            setRows((all) => [...all, { name: "", value: "", secret: true }])
          }
        >
          <Plus aria-hidden /> {t("ai.env.add")}
        </Button>
      </div>
      {rows.map((row, i) => (
        <div key={i} className="flex items-center gap-2">
          <Input
            value={row.name}
            aria-label={t("ai.env.name")}
            placeholder="API_KEY"
            spellCheck={false}
            autoComplete="off"
            className="flex-1 font-mono text-xs"
            onChange={(e) => {
              const name = e.target.value;
              set(i, {
                name,
                // A stored value belongs to the old name.
                value: row.value ?? "",
                ...(row.value ? {} : { secret: !name || looksSecret(name) }),
              });
            }}
          />
          <Input
            type={row.secret ? "password" : "text"}
            value={row.value ?? ""}
            aria-label={t("ai.env.value")}
            placeholder={t(
              row.value === null ? "ai.env.saved" : "ai.env.value",
            )}
            spellCheck={false}
            autoComplete="off"
            className="flex-1 font-mono text-xs"
            onChange={(e) => set(i, { value: e.target.value })}
          />
          <Button
            size="icon"
            variant="ghost"
            aria-pressed={row.secret}
            aria-label={t("ai.env.secret")}
            title={t("ai.env.secret")}
            onClick={() =>
              set(i, { secret: !row.secret, value: row.value ?? "" })
            }
          >
            {row.secret ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label={t("ai.env.remove", {
              name: row.name || t("ai.env.name"),
            })}
            onClick={() => setRows((all) => all.filter((_, at) => at !== i))}
          >
            <X aria-hidden />
          </Button>
        </div>
      ))}
      {dirty ? (
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => setRows(env)}>
            {t("common.cancel")}
          </Button>
          <Button
            size="sm"
            onClick={() =>
              void onSave(rows.filter((v) => v.name.trim() || v.value))
            }
          >
            {t("ai.env.save")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
