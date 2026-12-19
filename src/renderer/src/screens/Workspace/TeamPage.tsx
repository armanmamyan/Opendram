import { useEffect, useState } from "react";
import { useI18n } from "@apollo/kit";
import { ChevronRight, Cloud, Link2, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, SectionTitle } from "../../components/bits";
import { PageHeader } from "../../components/PageHeader";
import { call, isElectron } from "../../lib/casp";
import { useRouter } from "../../lib/router";
import { useApp } from "../../lib/store";
import { useVaultSwitch } from "../../lib/useVaultSwitch";
import { workspaceErrorText } from "../../lib/workspace-error";
import {
  connectionKey,
  sameConnection,
  type SavedWorkspaceInfo,
  type WorkspaceSetupDraft,
} from "../../../../shared/workspace";
import { ResetEmailDialog } from "./ResetEmailDialog";
import { SetupResumeCard } from "./SetupResumeCard";
import { SetupSteps } from "./SetupSteps";
import { WorkspaceConnectionDetails } from "./WorkspaceConnectionDetails";
import { WorkspaceMembers } from "./WorkspaceMembers";

/**
 * Team settings: the open workspace's connection, members, invitations and
 * maintenance. Setup, joining and signing in stay step-by-step dialogs.
 */
export function TeamPage() {
  const { t } = useI18n();
  const { workspace, showWorkspace, refreshVault } = useApp();
  const { route, navigate } = useRouter();
  const { openWorkspace } = useVaultSwitch();
  // Arrived here straight after creating the workspace.
  const welcome = route.query.get("welcome") === "1";
  const [running, setRunning] = useState(false);
  const [changingMember, setChangingMember] = useState(false);
  const busy = running || changingMember;
  const [failure, setFailure] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [resetEmail, setResetEmail] = useState(false);
  const [neonPilot, setNeonPilot] = useState(false);
  const [saved, setSaved] = useState<SavedWorkspaceInfo[]>([]);
  const [draft, setDraft] = useState<WorkspaceSetupDraft | null>(null);

  useEffect(() => {
    if (!isElectron) return;
    let active = true;
    void call("workspace.neonPilot")
      .then((pilot) => active && setNeonPilot(pilot))
      .catch(() => {});
    void call("workspace.list")
      .then((list) => active && setSaved(list))
      .catch(() => {});
    void call("workspace.draft.get")
      .then((next) => active && setDraft(next))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [workspace]);

  async function run(action: () => Promise<void>) {
    setRunning(true);
    setFailure("");
    setNotice("");
    try {
      await action();
    } catch (err) {
      setFailure(workspaceErrorText(err, t));
    } finally {
      setRunning(false);
    }
  }

  async function importLocal() {
    const result = await call("workspace.transfer", { action: "import" });
    if (result.completed) {
      await refreshVault();
      setNotice(t("workspace.imported"));
    }
  }

  async function backup() {
    const result = await call("workspace.transfer", { action: "backup" });
    if (result.completed)
      setNotice(t("workspace.backedUp", { path: result.path ?? "" }));
  }

  async function cancelImport() {
    await call("workspace.transfer", { action: "cancelImport" });
    setNotice(t("workspace.importCancelled"));
  }

  async function discardDraft() {
    await call("workspace.draft.save", null);
    setDraft(null);
  }

  const owner = workspace?.profile.role === "owner";
  const others = saved.filter(
    (target) =>
      !workspace || connectionKey(target) !== connectionKey(workspace),
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <PageHeader
        title={t(owner ? "workspace.team" : "workspace.title")}
        description={t(
          workspace ? "workspace.activeHint" : "workspace.description",
        )}
      />
      {workspace && owner && workspace.provider !== "neon" && (
        <ResetEmailDialog
          project={workspace.project}
          open={resetEmail}
          onOpenChange={setResetEmail}
        />
      )}
      <ConfirmDialog
        open={confirmSignOut}
        onOpenChange={setConfirmSignOut}
        title={t("workspace.exitTitle")}
        body={t("workspace.exitHint")}
        confirmLabel={t("workspace.signOut")}
        onConfirm={async () => {
          await call("workspace.signOut");
          await refreshVault();
          navigate("/", { replace: true });
        }}
      />

      {draft && (!workspace || !sameConnection(workspace, draft)) && (
        <SetupResumeCard
          draft={draft}
          disabled={busy}
          onContinue={() => showWorkspace("resume")}
          onDiscard={() => void run(discardDraft)}
        />
      )}
      {failure && (
        <p role="alert" className="text-destructive text-sm">
          {failure}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="bg-muted rounded-md p-3 text-sm break-words"
        >
          {notice}
        </p>
      )}

      {workspace && welcome && owner && (
        <section className="border-border bg-card space-y-4 rounded-lg border p-4">
          <SetupSteps step={3} />
          <p className="text-sm">{t("workspace.ready")}</p>
          <div className="flex flex-wrap gap-2">
            {!workspace.offline && workspace.profile.revision === "1" && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => void run(importLocal)}
              >
                {t("workspace.import")}
              </Button>
            )}
            <Button
              disabled={busy}
              onClick={() => navigate("/", { replace: true })}
            >
              {t("workspace.finish")}
            </Button>
          </div>
        </section>
      )}

      {workspace && (
        <section className="border-border bg-card space-y-3 rounded-lg border p-4">
          {workspace.offline && (
            <p role="status" className="text-sm">
              {t("workspace.reconnecting")}
            </p>
          )}
          <div className="border-border flex flex-wrap items-center justify-between gap-2 border-b pb-3">
            <div className="min-w-0 break-words">
              <p className="font-medium">
                {workspace.provider === "neon" ? "Neon" : "Supabase"} ·{" "}
                {workspace.profile.name}
              </p>
              <p className="text-muted-foreground text-sm">
                {workspace.profile.email} ·{" "}
                {t(`workspace.role.${workspace.profile.role}`)}
              </p>
            </div>
            <Button
              disabled={busy}
              variant="outline"
              onClick={() => setConfirmSignOut(true)}
            >
              {t("workspace.signOut")}
            </Button>
          </div>
          <p className="text-muted-foreground text-sm">
            {t(`workspace.access.${workspace.profile.role}`)}
          </p>
          <WorkspaceConnectionDetails
            key={connectionKey(workspace)}
            connection={workspace}
          />
        </section>
      )}

      {workspace && owner && (
        <section className="border-border bg-card rounded-lg border p-4">
          <WorkspaceMembers
            key={connectionKey(workspace)}
            offline={!!workspace.offline}
            onChanging={setChangingMember}
            disabled={running}
          />
        </section>
      )}

      {workspace && owner && !workspace.offline && (
        <section className="border-border bg-card rounded-lg border p-4 text-sm">
          <SectionTitle>{t("workspace.tools")}</SectionTitle>
          <p className="text-muted-foreground mb-3">
            {t("workspace.importHint")}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={busy || (workspace.provider === "neon" && !neonPilot)}
              size="sm"
              variant="outline"
              onClick={() => showWorkspace("upgrade")}
            >
              {t("workspace.upgrade")}
            </Button>
            {workspace.provider !== "neon" && (
              <Button
                disabled={busy}
                size="sm"
                variant="outline"
                onClick={() => setResetEmail(true)}
              >
                {t("workspace.resetMode")}
              </Button>
            )}
            <Button
              disabled={busy}
              size="sm"
              variant="outline"
              onClick={() => void run(importLocal)}
            >
              {t("workspace.import")}
            </Button>
            <Button
              disabled={busy}
              size="sm"
              variant="outline"
              onClick={() => void run(backup)}
            >
              {t("workspace.backup")}
            </Button>
            <Button
              disabled={busy}
              size="sm"
              variant="ghost"
              onClick={() => void run(cancelImport)}
            >
              {t("workspace.cancelImport")}
            </Button>
          </div>
        </section>
      )}

      <section className="border-border bg-card space-y-3 rounded-lg border p-4">
        <SectionTitle>
          {t(workspace ? "workspace.switch" : "workspace.start")}
        </SectionTitle>
        {others.map((target) => (
          <div
            className="flex flex-wrap items-center justify-between gap-2 text-sm"
            key={connectionKey(target)}
          >
            <span className="min-w-0">
              <span className="block truncate">{target.name}</span>
              <span className="text-muted-foreground block truncate text-xs">
                {target.email}
              </span>
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await openWorkspace(target);
                })
              }
            >
              {t(
                target.signedIn ? "workspace.open" : "workspace.signIn.submit",
              )}
            </Button>
          </div>
        ))}
        <div className="grid gap-2">
          {(
            [
              ["create", Cloud],
              ["join", Link2],
              ["signIn", LogIn],
            ] as const
          ).map(([key, Icon]) => (
            <button
              key={key}
              type="button"
              disabled={busy}
              onClick={() => showWorkspace(key)}
              className="border-border hover:bg-accent focus-visible:ring-ring flex items-center gap-3 rounded-lg border p-3 text-left text-sm focus-visible:ring-2"
            >
              <Icon aria-hidden className="size-5 shrink-0" />
              <span className="flex-1">
                <span className="block font-medium">
                  {t(`workspace.${key}`)}
                </span>
                <span className="text-muted-foreground mt-1 block text-xs leading-relaxed">
                  {t(`workspace.${key}Hint`)}
                </span>
              </span>
              <ChevronRight
                aria-hidden
                className="text-muted-foreground size-4 shrink-0"
              />
            </button>
          ))}
        </div>
        <Button
          size="sm"
          variant="link"
          className="px-0"
          disabled={busy}
          onClick={() => showWorkspace("recover")}
        >
          {t("workspace.recover")}
        </Button>
      </section>
    </div>
  );
}
