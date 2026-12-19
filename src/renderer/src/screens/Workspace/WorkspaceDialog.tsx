import { useEffect, useRef, useState, type FormEvent } from "react";
import { useI18n } from "@apollo/kit";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { call, CaspError, isElectron, onEvent } from "../../lib/casp";
import { useApp, type WorkspaceMode } from "../../lib/store";
import { ConfirmDialog } from "../../components/bits";
import { Input } from "../../components/controls";
import {
  projectReference,
  validProject,
  validPublicKey,
  validScopedPat,
  parseWorkspaceInvite,
  readResetCode,
  readResetLink,
  readSignInLink,
  type WorkspaceSetupDraft,
} from "../../../../shared/workspace";
import { useRouter } from "../../lib/router";
import { workspaceErrorText } from "../../lib/workspace-error";
import { ExternalLink } from "lucide-react";
import { SupabaseSetupToken } from "./SupabaseSetupToken";
import { SetupSteps } from "./SetupSteps";
import { WorkspaceResetEmail } from "./WorkspaceResetEmail";
import { WorkspaceSignIn } from "./WorkspaceSignIn";

/**
 * Step-by-step workspace flows: create (owner setup), join by link, sign in,
 * reset a forgotten password, update the project, recover owner access. Team settings live on /team.
 */
export function WorkspaceDialog() {
  const { t, locale } = useI18n();
  const {
    workspace,
    workspaceDialog,
    workspaceTarget,
    showWorkspace,
    hideWorkspace,
    refreshVault,
    setSettings,
    settings,
  } = useApp();
  const { navigate } = useRouter();
  const panel = useRef<HTMLDivElement>(null);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [activation, setActivation] = useState<"create" | "recover" | null>(
    null,
  );
  // Keep showing the last flow while the dialog animates closed.
  const lastMode = useRef<WorkspaceMode>("create");
  if (workspaceDialog) lastMode.current = workspaceDialog;
  const mode = lastMode.current;
  const previousDialog = useRef<WorkspaceMode | null>(null);
  const [team, setTeam] = useState<{
    name: string;
    email: string;
    seats: number;
  } | null>(null);
  const [connecting, setConnecting] = useState(false);
  const teamStep = mode === "create" && !connecting;
  const [neonPilot, setNeonPilot] = useState(false);
  const [provider, setProvider] = useState<"neon" | "supabase">("supabase");
  const [origin, setOrigin] = useState("");
  const [project, setProject] = useState("");
  const [publishableKey, setKey] = useState("");
  const [link, setLink] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [notice, setNotice] = useState("");
  const [updatedSupabase, setUpdatedSupabase] = useState(false);
  // The unfinished owner setup saved in main, and whether the activation link
  // in use came from it (an expired one then falls back to reconnecting).
  const [draft, setDraft] = useState<WorkspaceSetupDraft | null>(null);
  const [resumedLink, setResumedLink] = useState(false);
  // The emailed link arrived or its code checked out: show the password form.
  const [resetReady, setResetReady] = useState(false);

  useEffect(() => {
    if (!isElectron || !settings?.locale || busy || activation || confirm)
      return;
    async function readLink() {
      const pending = await call("workspace.pending");
      if (!pending) return;
      setActivation(null);
      setPasswordSaved(false);
      setFailure("");
      setNotice("");
      setTeam(null);
      setConnecting(false);
      const reset = readResetLink(pending);
      if (reset) {
        const usable = reset.kind !== "rejected";
        setLink(usable ? pending : "");
        setResetReady(usable);
        if (!usable) setFailure(t("workspace.error.RESET_LINK_INVALID"));
        // Keep the account, so Back can request another email.
        return showWorkspace(
          "resetPassword",
          workspaceDialog === "resetPassword" && workspaceTarget
            ? workspaceTarget
            : undefined,
        );
      }
      const connection = readSignInLink(pending);
      setLink(connection ? "" : pending);
      if (connection)
        showWorkspace("signIn", { ...connection, fromLink: true });
      else showWorkspace("join");
    }
    const check = () => void readLink().catch(() => {});
    const off = onEvent((event) => {
      if (event.event === "deeplink.workspace") check();
    });
    check();
    return off;
  }, [
    showWorkspace,
    settings?.locale,
    busy,
    activation,
    confirm,
    workspaceDialog,
    workspaceTarget,
    t,
  ]);

  useEffect(() => {
    panel.current?.scrollTo(0, 0);
  }, [mode, failure, notice, connecting]);

  useEffect(() => {
    const opening = previousDialog.current === null;
    previousDialog.current = workspaceDialog;
    if (!workspaceDialog) return;
    // Flows that act on the open workspace start from its connection.
    if (
      opening &&
      workspace &&
      (workspaceDialog === "upgrade" || workspaceDialog === "recover")
    ) {
      setProvider(workspace.provider ?? "supabase");
      setOrigin(workspace.origin ?? "");
      setProject(workspace.project);
      setKey(workspace.publishableKey);
    }
    let active = true;
    void call("workspace.neonPilot")
      .then((pilot) => {
        if (active) setNeonPilot(pilot);
      })
      .catch(() => {});
    void call("workspace.draft.get")
      .then((saved) => {
        if (!active) return;
        setDraft(saved);
        // Opening setup picks up an unfinished one where it stopped.
        if (
          workspaceDialog === "resume" ||
          (opening && workspaceDialog === "create")
        ) {
          if (saved) resume(saved);
          else if (workspaceDialog === "resume") start("create");
        }
      })
      .catch(() => {
        if (active && workspaceDialog === "resume") start("create");
      });
    return () => {
      active = false;
    };
    // resume/start only set state; re-running on their identity would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceDialog, workspace]);

  // Keep what the owner typed so a closed window or crash doesn't lose it.
  // The access token is never saved.
  useEffect(() => {
    if (mode !== "create" || !connecting || !team) return;
    const timer = setTimeout(() => {
      void call("workspace.draft.save", {
        provider,
        origin: provider === "neon" ? origin.trim() : undefined,
        project: project.trim(),
        publishableKey: publishableKey.trim(),
        name: team.name,
        email: team.email,
        seatLimit: team.seats,
      }).catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [mode, connecting, team, provider, origin, project, publishableKey]);

  function start(next: WorkspaceMode) {
    if (next === "create" && draft) return resume(draft);
    setResumedLink(false);
    setTeam(null);
    setConnecting(false);
    setFailure("");
    setNotice("");
    setActivation(null);
    setPasswordSaved(false);
    setLink("");
    setUpdatedSupabase(false);
    setProvider("supabase");
    setOrigin("");
    setProject("");
    setKey("");
    showWorkspace(next);
  }

  /** Pick up the saved setup at the step it reached. */
  function resume(saved: WorkspaceSetupDraft) {
    setFailure("");
    setNotice("");
    setPasswordSaved(false);
    setUpdatedSupabase(false);
    setProvider(saved.provider ?? "supabase");
    setOrigin(saved.origin ?? "");
    setProject(saved.project);
    setKey(saved.publishableKey);
    const hasTeam = Boolean(saved.name && saved.email);
    setTeam(
      hasTeam
        ? { name: saved.name, email: saved.email, seats: saved.seatLimit }
        : null,
    );
    if (saved.link) {
      setActivation("create");
      setLink(saved.link);
      setResumedLink(true);
      setConnecting(false);
      showWorkspace("join");
      return;
    }
    setActivation(null);
    setLink("");
    setResumedLink(false);
    setConnecting(hasTeam);
    showWorkspace("create");
  }

  /** The saved activation link no longer works: reconnect to issue a new one. */
  function reconnect() {
    setActivation(null);
    setLink("");
    setResumedLink(false);
    setPasswordSaved(false);
    setConnecting(Boolean(team));
    setDraft((current) => current && { ...current, link: undefined });
    showWorkspace("create");
    setNotice(t("workspace.resumeExpired"));
  }

  /** Close the dialog and forget the flow's state (saved setups stay). */
  function dismiss() {
    setResumedLink(false);
    setTeam(null);
    setConnecting(false);
    setFailure("");
    setNotice("");
    setActivation(null);
    setPasswordSaved(false);
    setLink("");
    setUpdatedSupabase(false);
    setProvider("supabase");
    setOrigin("");
    setProject("");
    setKey("");
    hideWorkspace();
  }

  /** Leave the reset step for sign-in, where another email can be sent. */
  function backToSignIn() {
    setNotice("");
    if (!workspaceTarget) return dismiss();
    setFailure("");
    setPasswordSaved(false);
    setLink("");
    showWorkspace("signIn", workspaceTarget);
  }

  function close() {
    if (busy) return;
    if (activation) {
      setConfirm(true);
      return;
    }
    dismiss();
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setFailure("");
    setNotice("");
    try {
      await action();
    } catch (err) {
      const code = err instanceof CaspError ? err.failure.detail : null;
      if (code === "NEON_SETUP_CANCELLED") return;
      setFailure(workspaceErrorText(err, t));
    } finally {
      setBusy(false);
    }
  }

  /** The workspace is open: go to it (to Team settings right after setup). */
  async function opened(justCreated = false) {
    setDraft(null);
    if (!settings?.locale) await setSettings({ locale });
    await refreshVault();
    dismiss();
    navigate(justCreated ? "/team?welcome=1" : "/", { replace: true });
  }

  function updateForActivation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !activation || !passwordSaved) return;
    const form = event.currentTarget;
    const token = String(new FormData(form).get("token") ?? "").trim();
    form.reset();
    if (!validScopedPat(token))
      return setFailure(t("workspace.error.INVALID_SCOPED_PAT"));
    const invite = parseWorkspaceInvite(link.trim());
    void run(async () => {
      await call("workspace.setup", {
        mode: "upgrade",
        project: invite.project,
        publishableKey: invite.publishableKey,
        token,
        name: "",
        email: "",
        seatLimit: 0,
      });
      setNotice(t("workspace.upgraded"));
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const tokenInput = event.currentTarget.elements.namedItem("token");

    const text = (key: string) => String(form.get(key) ?? "");
    if (teamStep) {
      const name = text("name").trim();
      const email = text("email").trim();
      if (!name) return setFailure(t("workspace.error.INVALID_NAME"));
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        return setFailure(t("workspace.error.INVALID_EMAIL"));
      setTeam({ name, email, seats: Number(text("seats")) });
      setFailure("");
      setConnecting(true);
      return;
    }
    const connection = {
      provider,
      origin: provider === "neon" ? origin.trim() : undefined,
      project: provider === "supabase" ? projectId : project.trim(),
      publishableKey: publishableKey.trim(),
    };
    if (settingPassword && !passwordSaved) {
      if (mode === "resetPassword") {
        if (!resetReady || !(readResetLink(link) || readResetCode(link)))
          return setFailure(t("workspace.error.RESET_LINK_INVALID"));
        if (text("password") !== text("confirmPassword"))
          return setFailure(t("workspace.error.PASSWORD_MISMATCH"));
      } else {
        const target = readSignInLink(link);
        if (target) {
          setLink("");
          return showWorkspace("signIn", { ...target, fromLink: true });
        }
        try {
          parseWorkspaceInvite(link.trim());
        } catch {
          return setFailure(t("workspace.error.INVITE_INVALID"));
        }
      }
      if (
        text("password").length < 12 ||
        new TextEncoder().encode(text("password")).length > 72
      ) {
        const field = event.currentTarget.elements.namedItem("password");
        if (field instanceof HTMLInputElement) field.focus();
        return setFailure(t("workspace.error.INVALID_PASSWORD"));
      }
    }
    if (!settingPassword && provider === "supabase") {
      if (!validProject(connection.project))
        return setFailure(t("workspace.projectUrl"));
      if (!validPublicKey(connection.publishableKey))
        return setFailure(t("workspace.error.INVALID_PROJECT_KEY"));
      if (!validScopedPat(text("token").trim())) {
        if (tokenInput instanceof HTMLInputElement) tokenInput.value = "";
        return setFailure(t("workspace.error.INVALID_SCOPED_PAT"));
      }
    }
    if (tokenInput instanceof HTMLInputElement) tokenInput.value = "";
    void run(async () => {
      if (settingPassword) {
        let result;
        try {
          const password = passwordSaved ? null : text("password");
          result = await call("workspace.accept", {
            link: link.trim(),
            password,
          });
        } catch (err) {
          if (
            resumedLink &&
            err instanceof CaspError &&
            err.failure.detail === "INVITE_INVALID"
          )
            return reconnect();
          if (
            err instanceof CaspError &&
            mode === "resetPassword" &&
            [
              "RESET_LINK_INVALID",
              "RESET_CODE_INVALID",
              "SIGN_IN_REQUIRED",
            ].includes(err.failure.detail ?? "")
          ) {
            setPasswordSaved(false);
            setLink("");
            setResetReady(false);
          }
          throw err;
        }
        if ("passwordSaved" in result) {
          setPasswordSaved(true);
          const message = t(`workspace.error.${result.issue}`);
          setFailure(
            result.issue === "WORKSPACE_UNREACHABLE"
              ? message
              : message + " (HTTP " + result.status + ")",
          );
          return;
        }
        await opened(activation === "create");
      } else if (
        mode === "create" ||
        mode === "upgrade" ||
        mode === "recover"
      ) {
        const invitation = await call("workspace.setup", {
          ...connection,
          mode,
          token: text("token").trim(),
          email: team?.email ?? text("email").trim(),
          name: team?.name ?? "",
          seatLimit: team?.seats ?? 0,
        });
        if (invitation) {
          if (mode === "create" && team)
            setDraft({
              provider,
              origin: connection.origin,
              project: connection.project,
              publishableKey: connection.publishableKey,
              name: team.name,
              email: team.email,
              seatLimit: team.seats,
              link: invitation,
              savedAt: Date.now(),
            });
          setActivation(mode === "upgrade" ? null : mode);
          setLink(invitation);
          showWorkspace("join");
        } else {
          setUpdatedSupabase(provider === "supabase");
          setNotice(t("workspace.upgraded"));
        }
      }
    });
  }

  if (!isElectron) return null;
  // Invitations and reset emails (link or code) share the password form.
  const settingPassword = mode === "join" || mode === "resetPassword";
  const setup = mode === "create" || mode === "upgrade" || mode === "recover";

  const projectId = projectReference(project);
  const setupStep =
    mode === "create" ? (teamStep ? 0 : 1) : activation === "create" ? 2 : null;
  const titleKey = passwordSaved
    ? "workspace.resume"
    : activation
      ? "workspace.activate"
      : mode === "resume"
        ? "workspace.create"
        : `workspace.${mode}`;
  const hintKey = passwordSaved
    ? "workspace.passwordSaved"
    : activation === "recover" || (mode === "resetPassword" && resetReady)
      ? "workspace.recoveryHint"
      : activation
        ? "workspace.activateHint"
        : teamStep
          ? "workspace.teamHint"
          : setup
            ? provider === "neon"
              ? "workspace.neon.setupHint"
              : mode === "create"
                ? "workspace.setupHint"
                : `workspace.${mode}Hint`
            : mode === "resume"
              ? "workspace.createHint"
              : `workspace.${mode}Hint`;

  if (mode === "resetPassword" && !resetReady)
    return (
      <Dialog
        open={Boolean(workspaceDialog)}
        onOpenChange={(open) => {
          if (!open) close();
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-lg grid-cols-[minmax(0,1fr)] overflow-y-auto">
          <WorkspaceResetEmail
            email={workspaceTarget?.email}
            busy={busy}
            failure={failure}
            notice={notice}
            onBack={backToSignIn}
            onContinue={(entry) => {
              const code = readResetCode(entry);
              if (code)
                return void run(async () => {
                  await call("workspace.verifyReset", { code });
                  setLink(code);
                  setResetReady(true);
                });
              const reset = readResetLink(entry);
              if (!reset || reset.kind === "rejected")
                return setFailure(t("workspace.error.RESET_ENTRY_INVALID"));
              setFailure("");
              setNotice("");
              setLink(entry.trim());
              setResetReady(true);
            }}
            onResend={() => {
              if (!workspaceTarget?.email || busy) return;
              const { project, publishableKey, email } = workspaceTarget;
              void run(async () => {
                await call("workspace.requestReset", {
                  project,
                  publishableKey,
                  email,
                });
                setNotice(t("workspace.resetEmail.resent"));
              });
            }}
          />
        </DialogContent>
      </Dialog>
    );

  if (mode === "signIn")
    return (
      <Dialog
        open={Boolean(workspaceDialog)}
        onOpenChange={(open) => {
          if (!open) close();
        }}
      >
        <DialogContent
          ref={panel}
          className="max-h-[90vh] max-w-lg grid-cols-[minmax(0,1fr)] overflow-y-auto"
        >
          <WorkspaceSignIn
            key={JSON.stringify(workspaceTarget)}
            target={workspaceTarget}
            busy={busy}
            onBusy={setBusy}
            onOpened={() => opened()}
            onInvite={(invite) => {
              setLink(invite);
              showWorkspace("join");
            }}
            onResetSent={(account) => {
              setFailure("");
              setNotice("");
              setLink("");
              setResetReady(false);
              setPasswordSaved(false);
              showWorkspace("resetPassword", account);
            }}
            onRecoverOwner={(account) => {
              setProvider("supabase");
              setOrigin("");
              setProject(account.project);
              setKey(account.publishableKey);
              showWorkspace("recover");
            }}
            onDismiss={dismiss}
          />
        </DialogContent>
      </Dialog>
    );

  return (
    <Dialog
      open={Boolean(workspaceDialog)}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        ref={panel}
        className="max-h-[90vh] max-w-2xl grid-cols-[minmax(0,1fr)] overflow-y-auto"
      >
        <ConfirmDialog
          open={confirm}
          onOpenChange={setConfirm}
          title={t(
            passwordSaved
              ? "workspace.leavePendingTitle"
              : "workspace.leaveTitle",
          )}
          body={t(
            passwordSaved
              ? "workspace.leavePendingHint"
              : "workspace.leaveHint",
          )}
          confirmLabel={t("workspace.leaveSetup")}
          onConfirm={dismiss}
        />
        <DialogHeader className="gap-1 pr-7">
          <DialogTitle className="leading-snug">{t(titleKey)}</DialogTitle>
          <DialogDescription>{t(hintKey)}</DialogDescription>
        </DialogHeader>
        {setupStep !== null && <SetupSteps step={setupStep} />}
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
        {passwordSaved && activation && (
          <details className="text-sm">
            <summary className="cursor-pointer font-medium">
              {t("workspace.upgrade")}
            </summary>
            <form className="mt-2 grid gap-3" onSubmit={updateForActivation}>
              <p className="text-muted-foreground">
                {t("workspace.upgradeHint")}
              </p>
              <fieldset disabled={busy} className="grid min-w-0 gap-3">
                <SupabaseSetupToken mode="upgrade" />
                <Button type="submit">{t("workspace.upgrade")}</Button>
              </fieldset>
            </form>
          </details>
        )}
        {((activation && provider === "supabase") ||
          (updatedSupabase && mode === "upgrade")) && (
          <SupabaseSetupToken mode="done" />
        )}
        {mode === "create" && connecting && team && (
          <p className="text-muted-foreground truncate text-sm">
            {team.name} · {team.email}
          </p>
        )}
        {mode === "resetPassword" && workspaceTarget?.email && (
          <p className="text-muted-foreground truncate text-sm">
            {workspaceTarget.email}
          </p>
        )}
        {mode === "resume" ? (
          <p role="status" className="text-muted-foreground text-sm">
            {t("common.loading")}
          </p>
        ) : updatedSupabase || (mode === "upgrade" && notice) ? (
          <div className="flex justify-end">
            <Button onClick={dismiss}>{t("common.close")}</Button>
          </div>
        ) : (
          <form
            key={teamStep ? "team" : `${mode}:${resetReady}`}
            className="grid gap-3"
            onSubmit={submit}
          >
            <fieldset disabled={busy} className="grid min-w-0 gap-3 text-sm">
              {setup && !teamStep && provider === "supabase" && (
                <div className="flex flex-wrap gap-x-4">
                  {(
                    [
                      ["openProjects", "https://supabase.com/dashboard"],
                      [
                        "openKeys",
                        "https://supabase.com/dashboard/project/" +
                          (validProject(projectId) ? projectId : "_") +
                          "/settings/api-keys",
                      ],
                    ] as const
                  ).map(([key, url]) => (
                    <Button
                      key={key}
                      size="sm"
                      type="button"
                      variant="link"
                      className="px-0"
                      onClick={() => void call("host.openExternal", { url })}
                    >
                      {t(`workspace.${key}`)}
                      <ExternalLink aria-hidden />
                    </Button>
                  ))}
                </div>
              )}
              {teamStep ? null : settingPassword ? (
                activation ||
                passwordSaved ||
                mode === "resetPassword" ? null : (
                  <label className="grid gap-1 text-sm">
                    {t("workspace.link")}
                    <Input
                      type="password"
                      autoComplete="off"
                      placeholder="opendram://workspace/join#…"
                      value={link}
                      onChange={(event) => setLink(event.target.value)}
                      required
                    />
                  </label>
                )
              ) : (
                <>
                  {neonPilot && mode !== "upgrade" && (
                    <label className="grid gap-1 text-sm">
                      {t("workspace.provider")}
                      <select
                        className="border-input bg-background rounded-md border px-3 py-2"
                        value={provider}
                        disabled={busy}
                        onChange={(event) => {
                          setProvider(
                            event.target.value === "neon" ? "neon" : "supabase",
                          );
                          const token =
                            event.target.form?.elements.namedItem("token");
                          if (token instanceof HTMLInputElement)
                            token.value = "";
                          setProject("");
                          setKey("");
                          setOrigin("");
                        }}
                      >
                        <option value="supabase">Supabase</option>
                        <option value="neon">Neon</option>
                      </select>
                    </label>
                  )}
                  <label className="grid gap-1 text-sm">
                    {t(
                      provider === "neon"
                        ? "workspace.neon.project"
                        : "workspace.project",
                    )}
                    <Input
                      required
                      autoComplete="off"
                      placeholder={
                        provider === "supabase"
                          ? "https://abcdefghijklmnopqrst.supabase.co"
                          : undefined
                      }
                      readOnly={mode === "upgrade" && provider === "supabase"}
                      value={project}
                      onChange={(event) => setProject(event.target.value)}
                    />
                    {provider === "supabase" && mode !== "upgrade" && (
                      <span className="text-muted-foreground text-xs">
                        {t("workspace.projectUrl")}
                      </span>
                    )}
                  </label>
                  {provider === "supabase" && (
                    <label className="grid gap-1 text-sm">
                      {t("workspace.publishableKey")}
                      <Input
                        required
                        placeholder="sb_publishable_…"
                        autoComplete="off"
                        value={publishableKey}
                        onChange={(event) => setKey(event.target.value)}
                      />
                      {setup && (
                        <span className="text-muted-foreground text-xs">
                          {t("workspace.keyHint")}
                        </span>
                      )}
                    </label>
                  )}
                </>
              )}
              {setup &&
                !teamStep &&
                (provider === "supabase" ? (
                  <SupabaseSetupToken mode={mode} />
                ) : (
                  <label className="grid gap-1 text-sm">
                    {t("workspace.neon.token")}
                    <Input
                      required
                      type="password"
                      name="token"
                      autoComplete="off"
                    />
                  </label>
                ))}
              {(teamStep || mode === "recover") && (
                <label className="grid gap-1 text-sm">
                  {t("workspace.ownerEmail")}
                  <Input
                    required
                    type="email"
                    name="email"
                    defaultValue={team?.email}
                    autoComplete="email"
                  />
                </label>
              )}
              {teamStep && (
                <div className="grid grid-cols-[2fr_1fr] gap-3">
                  <label className="grid gap-1 text-sm">
                    {t("workspace.name")}
                    <Input
                      required
                      name="name"
                      defaultValue={team?.name}
                      maxLength={120}
                    />
                  </label>
                  <label className="grid gap-1 text-sm">
                    {t("workspace.seats")}
                    <Input
                      required
                      name="seats"
                      defaultValue={team?.seats ?? 2}
                      type="number"
                      min={1}
                      max={2147483647}
                    />
                  </label>
                  <span className="text-muted-foreground col-span-2 text-xs">
                    {t("workspace.seatHint")}
                  </span>
                </div>
              )}
              {settingPassword && !passwordSaved && (
                <label className="grid gap-1 text-sm">
                  {t("workspace.newPassword")}
                  <Input
                    required
                    type="password"
                    name="password"
                    autoComplete="new-password"
                    autoFocus={Boolean(activation || link || resetReady)}
                  />
                  <span className="text-muted-foreground text-xs">
                    {t("workspace.error.INVALID_PASSWORD")}
                  </span>
                </label>
              )}
              {mode === "resetPassword" && !passwordSaved && (
                <label className="grid gap-1 text-sm">
                  {t("workspace.confirmPassword")}
                  <Input
                    required
                    type="password"
                    name="confirmPassword"
                    autoComplete="new-password"
                  />
                </label>
              )}
            </fieldset>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  if (activation) close();
                  else if (mode === "resetPassword") backToSignIn();
                  else if (mode === "create" && connecting) {
                    setFailure("");
                    setConnecting(false);
                  } else dismiss();
                }}
              >
                {t(activation ? "common.close" : "common.back")}
              </Button>
              <Button disabled={busy} type="submit">
                {busy
                  ? t(setup ? "workspace.connecting" : "common.loading")
                  : t(
                      passwordSaved
                        ? "common.retry"
                        : teamStep
                          ? "common.next"
                          : mode === "create"
                            ? "workspace.connectProject"
                            : mode === "resetPassword"
                              ? "workspace.resetPassword.submit"
                              : titleKey,
                    )}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
