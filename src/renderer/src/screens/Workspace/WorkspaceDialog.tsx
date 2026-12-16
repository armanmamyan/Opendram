import { useEffect, useState, type FormEvent } from "react";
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
import { useApp } from "../../lib/store";
import { Input } from "../../components/controls";
import {
  connectionKey,
  type WorkspaceConnection,
} from "../../../../shared/workspace";
import { WorkspaceMembers } from "./WorkspaceMembers";

type Mode = "home" | "create" | "join" | "signIn" | "upgrade" | "recover";

export function WorkspaceDialog() {
  const { t, locale } = useI18n();
  const {
    workspace,
    workspaceDialog,
    showWorkspace,
    hideWorkspace,
    refreshVault,
    setSettings,
    settings,
  } = useApp();
  const [mode, setMode] = useState<Mode>("home");
  const [saved, setSaved] = useState<
    (WorkspaceConnection & { name: string })[]
  >([]);
  const [neonPilot, setNeonPilot] = useState(false);
  const [provider, setProvider] = useState<"neon" | "supabase">("supabase");
  const [origin, setOrigin] = useState("");
  const [project, setProject] = useState("");
  const [publishableKey, setKey] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!isElectron) return;
    async function readLink() {
      const pending = await call("workspace.pending");
      if (!pending) return;
      setLink(pending);
      setMode("join");
      showWorkspace();
    }
    const check = () => void readLink().catch(() => {});
    const off = onEvent((event) => {
      if (event.event === "deeplink.workspace") check();
    });
    check();
    return off;
  }, [showWorkspace]);

  useEffect(() => {
    if (!workspaceDialog) return;
    void call("workspace.neonPilot")
      .then(setNeonPilot)
      .catch(() => {});
    void call("workspace.list")
      .then(setSaved)
      .catch(() => {});
  }, [workspaceDialog, workspace]);

  function start(next: Mode, target?: WorkspaceConnection) {
    setFailure("");
    setNotice("");
    setProvider(target?.provider ?? "supabase");
    setOrigin(target?.origin ?? "");
    setProject(target?.project ?? "");
    setKey(target?.publishableKey ?? "");
    setMode(next);
  }

  function close() {
    if (busy) return;
    start("home");
    setLink("");
    hideWorkspace();
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setFailure("");
    setNotice("");
    try {
      await action();
    } catch (err) {
      const code = err instanceof CaspError ? err.failure.detail : null;
      const label = code ? `workspace.error.${code}` : "";
      const translated = label ? t(label) : "";
      if (code === "NEON_SETUP_CANCELLED") return;
      setFailure(
        translated && translated !== label ? translated : t("workspace.failed"),
      );
    } finally {
      setBusy(false);
    }
  }

  async function opened() {
    if (!settings?.locale) await setSettings({ locale });
    await refreshVault();
    setLink("");
    setMode("home");
    hideWorkspace();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const tokenInput = event.currentTarget.elements.namedItem("token");
    if (tokenInput instanceof HTMLInputElement) tokenInput.value = "";
    const text = (key: string) => String(form.get(key) ?? "");
    const connection = {
      provider,
      origin: provider === "neon" ? origin.trim() : undefined,
      project: project.trim(),
      publishableKey: publishableKey.trim(),
    };
    void run(async () => {
      if (mode === "join") {
        await call("workspace.accept", {
          link: link.trim(),
          password: text("password"),
        });
        await opened();
      } else if (mode === "signIn") {
        await call("workspace.signIn", {
          ...connection,
          email: text("email"),
          password: text("password"),
        });
        await opened();
      } else if (mode !== "home") {
        const invitation = await call("workspace.setup", {
          ...connection,
          mode,
          token: text("token").trim(),
          email: text("email"),
          name: text("name"),
          seatLimit: Number(text("seats")),
        });
        if (invitation) {
          setLink(invitation);
          setMode("join");
        } else {
          setMode("home");
          setNotice(t("workspace.upgraded"));
        }
      }
    });
  }

  if (!isElectron) return null;
  const setup = mode === "create" || mode === "upgrade" || mode === "recover";

  return (
    <Dialog
      open={workspaceDialog}
      onOpenChange={(open) => (open ? showWorkspace() : close())}
    >
      <DialogContent className="max-h-[85vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {t(mode === "home" ? "workspace.title" : `workspace.${mode}`)}
          </DialogTitle>
          <DialogDescription>
            {t(
              setup
                ? provider === "neon"
                  ? "workspace.neon.setupHint"
                  : "workspace.setupHint"
                : "workspace.description",
            )}
          </DialogDescription>
        </DialogHeader>
        {failure && (
          <p role="alert" className="text-destructive text-sm">
            {failure}
          </p>
        )}
        {notice && (
          <p role="status" className="text-muted-foreground text-sm">
            {notice}
          </p>
        )}
        {mode === "home" ? (
          <div className="space-y-4">
            {workspace && (
              <section className="space-y-3">
                <div className="border-border flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                  <div>
                    <p className="font-medium">{workspace.profile.name}</p>
                    <p className="text-muted-foreground text-sm">
                      {workspace.profile.email} ·{" "}
                      {t(`workspace.role.${workspace.profile.role}`)}
                    </p>
                    {workspace.provider === "neon" && (
                      <input
                        aria-label={t("workspace.neon.origin")}
                        className="text-muted-foreground w-full bg-transparent text-xs"
                        value={workspace.origin ?? ""}
                        readOnly
                        onFocus={(event) => event.currentTarget.select()}
                      />
                    )}
                  </div>
                  <Button
                    disabled={busy}
                    variant="outline"
                    onClick={() =>
                      void run(async () => {
                        await call("workspace.signOut");
                        await refreshVault();
                      })
                    }
                  >
                    {t("workspace.signOut")}
                  </Button>
                </div>
                {workspace.profile.role === "owner" && (
                  <>
                    <WorkspaceMembers key={connectionKey(workspace)} />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        disabled={
                          busy || (workspace.provider === "neon" && !neonPilot)
                        }
                        size="sm"
                        variant="outline"
                        onClick={() => start("upgrade", workspace)}
                      >
                        {t("workspace.upgrade")}
                      </Button>
                      <Button
                        disabled={busy}
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void run(async () => {
                            const result = await call("workspace.transfer", {
                              action: "import",
                            });
                            if (result.completed)
                              setNotice(t("workspace.imported"));
                          })
                        }
                      >
                        {t("workspace.import")}
                      </Button>
                      <Button
                        disabled={busy}
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void run(async () => {
                            const result = await call("workspace.transfer", {
                              action: "backup",
                            });
                            if (result.completed)
                              setNotice(
                                t("workspace.backedUp", {
                                  path: result.path ?? "",
                                }),
                              );
                          })
                        }
                      >
                        {t("workspace.backup")}
                      </Button>
                      <Button
                        disabled={busy}
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          void run(async () => {
                            await call("workspace.transfer", {
                              action: "cancelImport",
                            });
                            setNotice(t("workspace.importCancelled"));
                          })
                        }
                      >
                        {t("workspace.cancelImport")}
                      </Button>
                    </div>
                  </>
                )}
              </section>
            )}
            {saved
              .filter(
                (target) =>
                  !workspace ||
                  connectionKey(target) !== connectionKey(workspace),
              )
              .map((target) => (
                <div
                  className="flex flex-wrap items-center justify-between gap-2 text-sm"
                  key={connectionKey(target)}
                >
                  <span>{target.name}</span>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        try {
                          await call("workspace.open", {
                            project: target.project,
                            provider: target.provider,
                            origin: target.origin,
                          });
                        } catch (err) {
                          start("signIn", target);
                          throw err;
                        }
                        await opened();
                      })
                    }
                  >
                    {t("workspace.open")}
                  </Button>
                </div>
              ))}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={busy} onClick={() => start("join")}>
                {t("workspace.join")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => start("create")}
              >
                {t("workspace.create")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => start("signIn")}
              >
                {t("workspace.signIn")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => start("recover", workspace ?? undefined)}
              >
                {t("workspace.recover")}
              </Button>
            </div>
          </div>
        ) : (
          <form key={mode} className="grid gap-3" onSubmit={submit}>
            {mode === "join" ? (
              <label className="grid gap-1 text-sm">
                {t("workspace.link")}
                <Input
                  type="password"
                  autoComplete="off"
                  value={link}
                  onChange={(event) => setLink(event.target.value)}
                  required
                />
              </label>
            ) : (
              <>
                {(neonPilot || mode === "signIn") && mode !== "upgrade" && (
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
                {provider === "neon" && mode === "signIn" ? (
                  <label className="grid gap-1 text-sm">
                    {t("workspace.neon.origin")}
                    <Input
                      required
                      type="url"
                      value={origin}
                      onChange={(event) => setOrigin(event.target.value)}
                    />
                  </label>
                ) : (
                  <label className="grid gap-1 text-sm">
                    {t(
                      provider === "neon"
                        ? "workspace.neon.project"
                        : "workspace.project",
                    )}
                    <Input
                      required
                      pattern={
                        provider === "neon" ? "[a-z0-9\\-]{1,60}" : "[a-z]{20}"
                      }
                      value={project}
                      onChange={(event) => setProject(event.target.value)}
                    />
                  </label>
                )}
                {provider === "supabase" && (
                  <label className="grid gap-1 text-sm">
                    {t("workspace.publishableKey")}
                    <Input
                      required
                      value={publishableKey}
                      onChange={(event) => setKey(event.target.value)}
                    />
                  </label>
                )}
              </>
            )}
            {setup && (
              <label className="grid gap-1 text-sm">
                {t(
                  provider === "neon"
                    ? "workspace.neon.token"
                    : "workspace.token",
                )}
                <Input
                  required
                  type="password"
                  name="token"
                  autoComplete="off"
                />
              </label>
            )}
            {mode !== "join" && mode !== "upgrade" && (
              <label className="grid gap-1 text-sm">
                {t("workspace.email")}
                <Input
                  required
                  type="email"
                  name="email"
                  autoComplete="email"
                />
              </label>
            )}
            {mode === "create" && (
              <div className="grid grid-cols-[1fr_8rem] gap-3">
                <label className="grid gap-1 text-sm">
                  {t("workspace.name")}
                  <Input required name="name" maxLength={120} />
                </label>
                <label className="grid gap-1 text-sm">
                  {t("workspace.seats")}
                  <Input
                    required
                    name="seats"
                    type="number"
                    min={1}
                    max={2147483647}
                  />
                </label>
              </div>
            )}
            {(mode === "join" || mode === "signIn") && (
              <label className="grid gap-1 text-sm">
                {t("workspace.password")}
                <Input
                  required
                  type="password"
                  name="password"
                  autoComplete={
                    mode === "join" ? "new-password" : "current-password"
                  }
                  minLength={mode === "join" ? 12 : undefined}
                  maxLength={72}
                />
              </label>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => start("home")}
              >
                {t("common.cancel")}
              </Button>
              <Button disabled={busy}>
                {busy ? t("common.loading") : t(`workspace.${mode}`)}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
