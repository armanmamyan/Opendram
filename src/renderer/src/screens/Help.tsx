import { WorkspaceAiSection } from "./Workspace/WorkspaceAiSection";
import { BrandLogo } from "../components/BrandLogo";
import { useState, useTransition } from "react";
import { useI18n } from "@apollo/kit";
import { PageHeader } from "../components/PageHeader";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  BookOpen,
  Bot,
  Compass,
  ExternalLink,
  Info,
  Scale,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { packLabel, type MessageKey } from "../i18n";
import { call, errorText, isElectron } from "../lib/casp";
import { useApp, useOp } from "../lib/store";
import { useRouter } from "../lib/router";
import { ConfirmDialog, SectionTitle } from "../components/bits";
import { useTour } from "../tour/useTour";
import { useKycTour } from "../tour/useKycTour";

/** Landing Help articles (opendram website /help), in reading order. */
const KYC_GUIDES = [
  "kyc-overview",
  "sumsub-byok",
  "kyc-new-user",
  "kyc-booking-gate",
  "kyc-reference",
] as const;

const REGULATION_LINKS: [MessageKey, string][] = [
  [
    "help.regulation.law",
    "https://www.arlis.am/DocumentView.aspx?DocID=210999",
  ],
  ["help.regulation.amendments", "https://www.arlis.am/hy/acts/226494"],
  ["help.regulation.package", "https://www.cba.am/en/Publication/9440/"],
  ["help.regulation.r701", "https://www.cba.am/en/board-documents/9430"],
  ["help.regulation.r702", "https://www.cba.am/en/board-documents/9434"],
  ["help.regulation.decision12", "https://www.arlis.am/hy/acts/220076"],
  ["help.regulation.statement", "https://www.cba.am/hy/Announcements/9343"],
  [
    "help.regulation.aml",
    "https://www.cba.am/file_manager/FMC/FMC%20EN/Laws/AML-CFT%20Law_eng.pdf",
  ],
];

export function Help() {
  const { t, locale } = useI18n();
  const { vault, pack, host, update, workspace } = useApp();
  const { route, navigate } = useRouter();
  const startTour = useTour();
  const startKycTour = useKycTour();
  const [removing, setRemoving] = useState(false);
  const [pending, startTransition] = useTransition();
  const { data: version } = useOp(() => call("engine.version"), []);
  const { data: proposals } = useOp(
    () => (workspace ? Promise.resolve([]) : call("proposal.list")),
    [workspace],
  );
  const section = route.query.get("section");

  const openInVault = (rel: string) =>
    vault && call("host.openPath", { path: `${vault.path}/${rel}` });

  return (
    <div className="mx-auto max-w-3xl space-y-8 p-6">
      <PageHeader title={t("help.title")} />

      <section>
        <div className="border-border bg-card flex flex-wrap items-center gap-3 rounded-md border p-4">
          <Compass className="text-muted-foreground size-5" aria-hidden />
          <span className="flex-1 text-sm font-medium">{t("help.tour")}</span>
          <Button
            size="sm"
            onClick={() =>
              startTour({ seedInstalled: vault?.seedInstalled ?? false })
            }
          >
            {t("help.tour")}
          </Button>
        </div>
      </section>

      {isElectron && (
        <section className="border-border bg-card rounded-lg border p-4 text-sm">
          <SectionTitle>{t("workspace.title")}</SectionTitle>
          <ol className="text-muted-foreground my-3 list-decimal space-y-2 pl-5">
            {["connect", "invite", "join", "work"].map((key) => (
              <li key={key}>{t(`workspace.guide.${key}`)}</li>
            ))}
          </ol>
          <Button variant="outline" onClick={() => navigate("/team")}>
            {t(
              workspace
                ? workspace.profile.role === "owner"
                  ? "workspace.team"
                  : "workspace.details"
                : "workspace.start",
            )}
          </Button>
        </section>
      )}
      <section id="kyc">
        <div className="border-border bg-card flex flex-wrap items-center gap-3 rounded-md border p-4">
          <ShieldCheck className="text-muted-foreground size-5" aria-hidden />
          <span className="flex-1 text-sm font-medium">
            {t("help.kycTour")}
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              startKycTour({
                seedInstalled: vault?.seedInstalled ?? false,
                returnTo: "/help?section=kyc",
              })
            }
          >
            {t("help.kycTour")}
          </Button>
        </div>
        <div className="mt-3">
          <SectionTitle>{t("help.kycGuides")}</SectionTitle>
          <p className="text-muted-foreground mb-2 text-xs">
            {t("help.kycGuides.hint")}
          </p>
          <ul className="border-border bg-card divide-border divide-y rounded-md border text-sm">
            {KYC_GUIDES.map((slug) => (
              <li key={slug}>
                <button
                  type="button"
                  className="hover:bg-muted/50 flex w-full items-center gap-2 px-4 py-2 text-left"
                  onClick={() =>
                    void call("host.openHelp", {
                      slug,
                      locale: locale as "hy" | "ru" | "en",
                    })
                  }
                >
                  <span className="flex-1">{t(`help.guide.${slug}`)}</span>
                  <ExternalLink
                    className="text-muted-foreground size-4"
                    aria-hidden
                  />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section
        id="ai"
        data-tour="help-ai"
        className={
          section === "ai"
            ? "ring-primary/40 rounded-md ring-2 ring-offset-2"
            : ""
        }
      >
        <SectionTitle>{t("help.ai")}</SectionTitle>
        {workspace ? (
          <WorkspaceAiSection key={workspace.project} />
        ) : (
          <div className="border-border bg-card space-y-3 rounded-md border p-4 text-sm">
            <p className="flex items-start gap-2">
              <Bot
                className="text-muted-foreground mt-0.5 size-4 shrink-0"
                aria-hidden
              />{" "}
              {t("help.ai.body1")}
            </p>
            <p>{t("help.ai.body2")}</p>
            <p className="text-success">{t("help.ai.allowed")}</p>
            <p className="text-destructive">{t("help.ai.forbidden")}</p>
            <div className="grid gap-2 md:grid-cols-3">
              <pre className="bg-muted mono overflow-auto rounded-md p-3 text-xs">
                <strong>Claude Code</strong>
                {"\n"}cd "{vault?.path ?? "/path/to/MyDesk.opendram"}"{"\n"}
                {t("help.ai.claudeHint")}
              </pre>
              <pre className="bg-muted mono overflow-auto rounded-md p-3 text-xs">
                <strong>Codex CLI</strong>
                {"\n"}codex --cd "{vault?.path ?? "/path/to/MyDesk.opendram"}"
              </pre>
              <pre className="bg-muted mono overflow-auto rounded-md p-3 text-xs">
                <strong>{t("help.ai.other")}</strong>
                {"\n"}
                {t("help.ai.grokOpen")}
                {"\n"}
                {t("help.ai.grokAvoid")}
              </pre>
            </div>
            <div className="flex flex-wrap gap-2">
              {isElectron ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void openInVault("HELP/USING-WITH-AI.md")}
                >
                  {t("help.ai.openHelp")}
                </Button>
              ) : null}
              {isElectron ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void openInVault("AGENTS.md")}
                >
                  AGENTS.md
                </Button>
              ) : null}
              {isElectron ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void openInVault(".agents/skills/open-dram-vault/SKILL.md")
                  }
                >
                  {t("help.ai.openSkill")}
                </Button>
              ) : null}
            </div>
            <div className="border-border mt-3 space-y-2 border-t pt-3">
              <p className="text-sm font-medium">{t("help.ai.proposals")}</p>
              <p className="text-muted-foreground text-xs">
                {t("help.ai.proposalsHint")}
              </p>
              {proposals && proposals.length > 0 ? (
                <ul className="space-y-2">
                  {proposals.map((p) => (
                    <li
                      key={p.file}
                      className="bg-muted/40 flex flex-wrap items-center gap-2 rounded-md px-3 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="mono truncate text-xs">{p.file}</p>
                        <p className="text-muted-foreground truncate text-xs">
                          {p.valid
                            ? [p.kind, p.note].filter(Boolean).join(" · ")
                            : t("help.ai.invalidProposal")}
                        </p>
                      </div>
                      {p.valid ? (
                        <Button
                          size="sm"
                          disabled={pending}
                          onClick={() =>
                            startTransition(async () => {
                              try {
                                await call("proposal.apply", { file: p.file });
                                toast.success(t("help.ai.applied"));
                              } catch (e) {
                                toast.error(errorText(e, locale));
                              }
                            })
                          }
                        >
                          {t("help.ai.applyProposal")}
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            try {
                              await call("proposal.dismiss", { file: p.file });
                              toast.success(t("help.ai.dismissed"));
                            } catch (e) {
                              toast.error(errorText(e, locale));
                            }
                          })
                        }
                      >
                        {t("help.ai.dismissProposal")}
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground text-xs">
                  {t("help.ai.proposalsEmpty")}
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      {!workspace && (
        <section>
          <SectionTitle>{t("help.dataModel")}</SectionTitle>
          {pack ? (
            <p className="text-muted-foreground mb-2 text-xs">
              {packLabel(pack.id, locale)} · v{pack.version} —{" "}
              {t("help.dataModel.hint")}
            </p>
          ) : null}
          <div className="border-border bg-card flex flex-wrap items-center gap-3 rounded-md border p-4 text-sm">
            <BookOpen className="text-muted-foreground size-5" aria-hidden />
            <span className="flex-1">HELP/DATA-MODEL.md</span>
            {isElectron ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => void openInVault("HELP/DATA-MODEL.md")}
              >
                {t("common.open")}
              </Button>
            ) : null}
          </div>
        </section>
      )}

      <section>
        <SectionTitle>{t("help.regulation")}</SectionTitle>
        <div className="border-border bg-card rounded-md border p-4 text-sm">
          <p className="flex items-start gap-2">
            <Scale
              className="text-muted-foreground mt-0.5 size-4 shrink-0"
              aria-hidden
            />{" "}
            {t("help.regulation.body")}
          </p>
          <ul className="mt-3 space-y-1">
            {REGULATION_LINKS.map(([label, url]) => (
              <li key={url}>
                <button
                  type="button"
                  className="text-primary inline-flex items-center gap-1 hover:underline"
                  onClick={() => void call("host.openExternal", { url })}
                >
                  {t(label)} <ExternalLink className="size-3" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section>
        <SectionTitle>{t("help.about")}</SectionTitle>
        <div className="border-border bg-card mb-2 flex items-center gap-3 rounded-md border p-4">
          <div>
            <BrandLogo className="mb-2 w-44" />
            <p className="text-muted-foreground text-xs">
              {t(workspace ? "workspace.title" : "app.local")}
            </p>
          </div>
        </div>
        <dl className="border-border bg-card grid grid-cols-[200px_1fr] gap-x-4 gap-y-1.5 rounded-md border p-4 text-sm">
          <dt className="text-muted-foreground">{t("help.about.app")}</dt>
          <dd className="num">{host?.appVersion ?? t("help.about.dev")}</dd>
          <dt className="text-muted-foreground">{t("help.about.engine")}</dt>
          <dd className="num">
            {version?.engineVersion ?? "—"} · {version?.protocol ?? ""}
          </dd>
          <dt className="text-muted-foreground">{t("help.about.schema")}</dt>
          <dd className="num">
            {vault ? `${vault.format}/${vault.schemaVersion}` : "—"} (
            {t("help.about.engine")} {version?.schemaVersion ?? "—"})
          </dd>
          <dt className="text-muted-foreground">{t("help.about.electron")}</dt>
          <dd className="num">
            {host?.electronVersion || "—"} · {t("help.about.node")}{" "}
            {host?.nodeVersion} · {t("help.about.chrome")}{" "}
            {host?.chromeVersion || "—"}
          </dd>
          <dt className="text-muted-foreground">{t("help.about.api")}</dt>
          <dd className="mono text-xs">{host?.apiUrl}</dd>
        </dl>
        <div className="mt-3 flex items-center gap-3 text-sm">
          <Button
            size="sm"
            variant="outline"
            onClick={() => void call("update.check")}
            disabled={update.state === "unsupported"}
          >
            <Info aria-hidden /> {t("help.about.update")}
          </Button>
          {update.state === "ready" ? (
            <Button size="sm" onClick={() => void call("update.install")}>
              {t("help.about.updateReady", { version: update.version ?? "" })}
            </Button>
          ) : null}
          {update.state === "none" ? (
            <span className="text-muted-foreground text-xs">
              {t("help.about.updateNone")}
            </span>
          ) : null}
          {update.state === "downloading" || update.state === "available" ? (
            <span className="text-muted-foreground num text-xs">
              {t("update.downloading", {
                version: update.version ?? "",
                percent: update.percent ?? 0,
              })}
            </span>
          ) : null}
          {update.state === "error" ? (
            <span className="text-muted-foreground text-xs">
              {t("update.failed")}
            </span>
          ) : null}
          {host?.downloadUrl &&
          (update.state === "error" || update.state === "unsupported") ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                void call("host.openExternal", { url: host.downloadUrl! })
              }
            >
              {t("update.download")}
            </Button>
          ) : null}
        </div>
      </section>

      {vault && !workspace ? (
        <section>
          <div className="border-border bg-card flex flex-wrap items-center gap-3 rounded-md border p-4 text-sm">
            <Trash2 className="text-muted-foreground size-5" aria-hidden />
            <span className="flex-1">
              {vault.seedInstalled
                ? t("help.removeSeed")
                : t("help.installSeed")}
            </span>
            {vault.seedInstalled ? (
              <Button
                size="sm"
                variant="destructive"
                onClick={() => setRemoving(true)}
              >
                {t("help.removeSeed")}
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                onClick={() => void call("seed.install")}
              >
                {t("help.installSeed")}
              </Button>
            )}
          </div>
          <ConfirmDialog
            open={removing}
            onOpenChange={setRemoving}
            title={t("help.removeSeed")}
            body={t("help.removeSeedConfirm")}
            destructive
            onConfirm={async () => {
              await call("seed.remove");
            }}
          />
        </section>
      ) : null}
    </div>
  );
}
