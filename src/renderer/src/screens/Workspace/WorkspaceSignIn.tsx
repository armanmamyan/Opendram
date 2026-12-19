import { useEffect, useState, type FormEvent } from "react";
import { useI18n } from "@apollo/kit";
import { Button } from "@/components/ui/button";
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "../../components/bits";
import { Input } from "../../components/controls";
import { call } from "../../lib/casp";
import { useApp, type SignInTarget } from "../../lib/store";
import { needsSignIn, workspaceErrorText } from "../../lib/workspace-error";
import {
  connectionKey,
  neonOrigin,
  parseWorkspaceInvite,
  projectReference,
  readSignInLink,
  sameConnection,
  validProject,
  validPublicKey,
  workspaceHost,
  type SavedWorkspaceInfo,
  type WorkspaceConnection,
} from "../../../../shared/workspace";

/**
 * choose: pick a remembered workspace. locate: find one this device has not
 * seen (link or manual details). verify: check the address a link points to.
 * password: the email and password, the only step a returning member sees.
 * forgot: email a reset link, or use a recovery link from an owner.
 */
type Step = "loading" | "choose" | "locate" | "verify" | "password" | "forgot";

export function WorkspaceSignIn({
  target,
  busy,
  onBusy,
  onOpened,
  onInvite,
  onResetSent,
  onRecoverOwner,
  onDismiss,
}: {
  target: SignInTarget | null;
  busy: boolean;
  onBusy: (busy: boolean) => void;
  onOpened: () => Promise<void>;
  /** Continue in the join flow, with the pasted invitation if there is one. */
  onInvite: (link: string) => void;
  /** A reset email is on its way: continue with the new password. */
  onResetSent: (account: SignInTarget) => void;
  /** Recover the owner account with a Supabase access token. */
  onRecoverOwner: (account: SignInTarget) => void;
  onDismiss: () => void;
}) {
  const { t } = useI18n();
  // What was open when the flow started: opening another one ends the flow.
  const [workspace] = useState(useApp().workspace);
  const [step, setStep] = useState<Step>("loading");
  const [saved, setSaved] = useState<SavedWorkspaceInfo[]>([]);
  const [account, setAccount] = useState<SignInTarget | null>(null);
  const [manual, setManual] = useState(false);
  const [provider, setProvider] = useState<"supabase" | "neon">("supabase");
  const [failure, setFailure] = useState("");
  const [forgetting, setForgetting] = useState(false);

  const remembered =
    account && saved.find((item) => sameConnection(item, account));
  // Signing in to the workspace that is already open makes no sense.
  const choices = saved.filter(
    (item) => !workspace || !sameConnection(item, workspace),
  );

  useEffect(() => {
    let active = true;
    void call("workspace.list")
      .catch(() => [] as SavedWorkspaceInfo[])
      .then((list) => {
        if (!active) return;
        setSaved(list);
        if (target) return locate(target, list);
        const others = list.filter(
          (item) => !workspace || !sameConnection(item, workspace),
        );
        const only = others.length === 1 ? others[0] : undefined;
        if (only && !only.signedIn) return locate(only, list);
        setStep(others.length ? "choose" : "locate");
      });
    return () => {
      active = false;
    };
    // The parent remounts this flow for a new target.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Go to the password, checking the address first when a link supplied it. */
  function locate(next: SignInTarget, list = saved): void {
    setFailure("");
    const known = list.find((item) => sameConnection(item, next));
    if (next.fromLink && known?.signedIn)
      return open(known, { ...next, fromLink: false });
    setAccount(
      known
        ? {
            ...next,
            project: next.project || known.project,
            name: known.name,
            email: known.email,
          }
        : next,
    );
    setStep(next.fromLink && !known ? "verify" : "password");
  }

  async function run(action: () => Promise<void>) {
    onBusy(true);
    setFailure("");
    try {
      await action();
    } catch (err) {
      setFailure(workspaceErrorText(err, t));
    } finally {
      onBusy(false);
    }
  }

  /** Use the saved session; `retry` is where to sign in if it has ended. */
  function open(
    choice: SavedWorkspaceInfo,
    retry: SignInTarget = choice,
  ): void {
    if (!choice.signedIn) return locate(retry);
    void run(async () => {
      try {
        await call("workspace.open", {
          project: choice.project,
          provider: choice.provider,
          origin: choice.origin,
        });
      } catch (err) {
        if (!needsSignIn(err)) {
          setStep("choose");
          throw err;
        }
        locate(retry);
        // An expired session explains itself; lost access does not.
        if (err.failure.detail !== "SIGN_IN_REQUIRED") throw err;
        return;
      }
      await onOpened();
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? "").trim();

    if (step === "verify") return setStep("password");
    if (step === "locate") {
      if (!manual) {
        const link = text("link");
        const connection = readSignInLink(link);
        if (connection) return locate({ ...connection, fromLink: true });
        try {
          parseWorkspaceInvite(link);
        } catch {
          return setFailure(t("workspace.signIn.badLink"));
        }
        return onInvite(link);
      }
      let connection: WorkspaceConnection;
      if (provider === "neon") {
        try {
          connection = {
            provider,
            origin: neonOrigin(text("origin")),
            project: "",
            publishableKey: "",
          };
        } catch {
          return setFailure(t("workspace.error.NEON_INVALID_ORIGIN"));
        }
      } else {
        connection = {
          provider,
          project: projectReference(text("project")),
          publishableKey: text("key"),
        };
        if (!validProject(connection.project))
          return setFailure(t("workspace.projectUrl"));
        if (!validPublicKey(connection.publishableKey))
          return setFailure(t("workspace.error.INVALID_PROJECT_KEY"));
      }
      return locate(connection);
    }
    if (!account) return;
    const email = text("email");
    if (step === "forgot")
      return void run(async () => {
        await call("workspace.requestReset", {
          project: account.project,
          publishableKey: account.publishableKey,
          email,
        });
        onResetSent({ ...account, email, fromLink: false });
      });
    const password = String(form.get("password") ?? "");
    void run(async () => {
      await call("workspace.signIn", {
        provider: account.provider,
        origin: account.origin,
        project: account.project,
        publishableKey: account.publishableKey,
        email,
        password,
      });
      await onOpened();
    });
  }

  function another() {
    setFailure("");
    setAccount(null);
    setManual(false);
    setStep("locate");
  }

  function back() {
    setFailure("");
    if (step === "locate" && manual) return setManual(false);
    if (step === "forgot") return setStep("password");
    if (step === "verify" || (step === "password" && !remembered))
      return another();
    if (step !== "choose" && choices.length > 0) {
      setAccount(null);
      return setStep("choose");
    }
    onDismiss();
  }

  const host = account ? workspaceHost(account) : "";
  const title =
    step === "verify"
      ? t("workspace.signIn.verify")
      : step === "forgot"
        ? t("workspace.forgot")
        : step === "password" && account?.name
          ? t("workspace.signIn.to", { name: account.name })
          : t("workspace.signIn");
  const hint =
    step === "loading"
      ? t("common.loading")
      : t(
          step === "locate" && manual
            ? "workspace.signIn.manualHint"
            : `workspace.signIn.${step}Hint`,
        );

  return (
    <>
      <DialogHeader className="gap-1 pr-7">
        <DialogTitle className="leading-snug break-words">{title}</DialogTitle>
        <DialogDescription>{hint}</DialogDescription>
      </DialogHeader>
      {failure && (
        <p role="alert" className="text-destructive text-sm">
          {failure}
        </p>
      )}
      {remembered && (
        <ConfirmDialog
          open={forgetting}
          onOpenChange={setForgetting}
          title={t("workspace.forgetTitle", { name: remembered.name })}
          body={t("workspace.forgetHint")}
          confirmLabel={t("workspace.forget")}
          destructive
          onConfirm={async () => {
            await call("workspace.forget", {
              project: remembered.project,
              provider: remembered.provider,
              origin: remembered.origin,
            });
            const rest = saved.filter((item) => item !== remembered);
            setSaved(rest);
            another();
            if (rest.some((i) => !workspace || !sameConnection(i, workspace)))
              setStep("choose");
          }}
        />
      )}
      {step === "choose" && (
        <div className="grid gap-3">
          <ul className="border-border divide-y rounded-md border">
            {choices.map((choice) => (
              <li
                key={connectionKey(choice)}
                className="flex items-center justify-between gap-3 px-3 py-2"
              >
                <span className="min-w-0 text-sm">
                  <span className="block truncate font-medium">
                    {choice.name}
                  </span>
                  <span className="text-muted-foreground block truncate text-xs">
                    {choice.email || workspaceHost(choice)}
                  </span>
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  aria-label={
                    t(
                      choice.signedIn
                        ? "workspace.open"
                        : "workspace.signIn.submit",
                    ) +
                    " · " +
                    choice.name
                  }
                  onClick={() => open(choice)}
                >
                  {t(
                    choice.signedIn
                      ? "workspace.open"
                      : "workspace.signIn.submit",
                  )}
                </Button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap justify-between gap-2">
            <Button
              variant="link"
              className="px-0"
              disabled={busy}
              onClick={another}
            >
              {t("workspace.signIn.another")}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={onDismiss}>
              {t("common.close")}
            </Button>
          </div>
        </div>
      )}
      {(step === "locate" ||
        step === "verify" ||
        step === "password" ||
        step === "forgot") && (
        <form
          key={`${step}:${manual}`}
          className="grid gap-3"
          onSubmit={submit}
        >
          <fieldset disabled={busy} className="grid min-w-0 gap-3 text-sm">
            {step === "locate" && !manual && (
              <label className="grid gap-1">
                {t("workspace.signIn.link")}
                <Input
                  required
                  autoFocus
                  name="link"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="opendram://workspace/sign-in#…"
                />
              </label>
            )}
            {step === "locate" && manual && (
              <>
                <label className="grid gap-1">
                  {t("workspace.provider")}
                  <select
                    name="provider"
                    className="border-input bg-background rounded-md border px-3 py-2"
                    value={provider}
                    onChange={(event) =>
                      setProvider(
                        event.target.value === "neon" ? "neon" : "supabase",
                      )
                    }
                  >
                    <option value="supabase">Supabase</option>
                    <option value="neon">Neon</option>
                  </select>
                </label>
                {provider === "neon" ? (
                  <label className="grid gap-1">
                    {t("workspace.neon.origin")}
                    <Input required type="url" name="origin" />
                  </label>
                ) : (
                  <>
                    <label className="grid gap-1">
                      {t("workspace.project")}
                      <Input
                        required
                        name="project"
                        autoComplete="off"
                        placeholder="https://abcdefghijklmnopqrst.supabase.co"
                      />
                    </label>
                    <label className="grid gap-1">
                      {t("workspace.publishableKey")}
                      <Input
                        required
                        name="key"
                        autoComplete="off"
                        placeholder="sb_publishable_…"
                      />
                    </label>
                  </>
                )}
              </>
            )}
            {step === "verify" && (
              <p className="bg-muted mono rounded-md p-3 break-all">{host}</p>
            )}
            {(step === "password" || step === "forgot") && account && (
              <>
                {!remembered && (
                  <p className="text-muted-foreground mono text-xs break-all">
                    {host}
                  </p>
                )}
                <label className="grid gap-1">
                  {t("workspace.email")}
                  <Input
                    required
                    type="email"
                    name="email"
                    defaultValue={account.email}
                    autoComplete="username"
                    autoFocus={step === "forgot" || !account.email}
                  />
                </label>
                {step === "password" && (
                  <label className="grid gap-1">
                    {t("workspace.password")}
                    <Input
                      required
                      type="password"
                      name="password"
                      autoComplete="current-password"
                      autoFocus={Boolean(account.email)}
                    />
                  </label>
                )}
                {step === "password" && account.provider !== "neon" && (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto justify-self-start p-0"
                    onClick={(event) => {
                      const email =
                        event.currentTarget.form?.elements.namedItem("email");
                      if (email instanceof HTMLInputElement)
                        setAccount({ ...account, email: email.value.trim() });
                      setFailure("");
                      setStep("forgot");
                    }}
                  >
                    {t("workspace.forgot.link")}
                  </Button>
                )}
                {step === "forgot" && (
                  <div className="border-border grid justify-items-start gap-2 border-t pt-3">
                    <p className="text-muted-foreground text-xs leading-relaxed">
                      {t("workspace.forgot.otherHint")}
                    </p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        className="h-auto p-0"
                        onClick={() => onInvite("")}
                      >
                        {t("workspace.forgot.haveLink")}
                      </Button>
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        className="h-auto p-0"
                        onClick={() => onRecoverOwner(account)}
                      >
                        {t("workspace.recover")}
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </fieldset>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-x-4">
              {step === "locate" && !manual && (
                <Button
                  type="button"
                  variant="link"
                  className="px-0"
                  disabled={busy}
                  onClick={() => {
                    setFailure("");
                    setManual(true);
                  }}
                >
                  {t("workspace.signIn.manual")}
                </Button>
              )}
              {step === "password" && (
                <Button
                  type="button"
                  variant="link"
                  className="px-0"
                  disabled={busy}
                  onClick={another}
                >
                  {t("workspace.signIn.another")}
                </Button>
              )}
              {step === "password" && remembered && (
                <Button
                  type="button"
                  variant="link"
                  className="text-muted-foreground px-0"
                  disabled={busy}
                  onClick={() => setForgetting(true)}
                >
                  {t("workspace.forget")}
                </Button>
              )}
            </div>
            <div className="ml-auto flex gap-2">
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={back}
              >
                {t("common.back")}
              </Button>
              <Button type="submit" disabled={busy}>
                {t(
                  busy
                    ? "common.loading"
                    : step === "password"
                      ? "workspace.signIn.submit"
                      : step === "forgot"
                        ? "workspace.forgot.submit"
                        : "common.next",
                )}
              </Button>
            </div>
          </div>
        </form>
      )}
    </>
  );
}
