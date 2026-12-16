import { useEffect, useRef, useState, useTransition } from "react";
import { useI18n } from "@apollo/kit";
import { Button } from "@/components/ui/button";
import { call, platform } from "../lib/casp";
import { useApp } from "../lib/store";
import { SectionTitle } from "./bits";
import {
  formatShortcut,
  resolveShortcuts,
  shortcutActions,
  shortcutFromEvent,
  shortcutProblem,
  type ShortcutAction,
  type ShortcutOverrides,
} from "../../../shared/shortcuts";

const labels = {
  palette: "common.palette",
  "record.new": "shortcuts.newRecord",
  "subject.new": "subjects.new",
  "vault.open": "shortcuts.openVault",
  "vault.close": "shortcuts.closeVault",
  settings: "nav.settings",
  "nav.users": "nav.subjects",
  "nav.wallets": "nav.wallets",
  "nav.transactions": "nav.transactions",
  "nav.cases": "nav.cases",
} as const;

export function KeyboardShortcutsSection() {
  const { t } = useI18n();
  const { settings, setSettings } = useApp();
  const [recording, setRecording] = useState<ShortcutAction | null>(null);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const capture = useRef<ShortcutAction | null>(null);
  const bindings = resolveShortcuts(settings?.shortcuts);

  function stop() {
    capture.current = null;
    setRecording(null);
    void call("host.shortcuts.capture", { active: false }).catch(() => {});
  }
  useEffect(() => {
    const release = () => {
      capture.current = null;
      setRecording(null);
      void call("host.shortcuts.capture", { active: false }).catch(() => {});
    };
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("blur", release);
      release();
    };
  }, []);

  async function begin(action: ShortcutAction) {
    setMessage("");
    capture.current = action;
    setRecording(action);
    try {
      await call("host.shortcuts.capture", { active: true });
      // A blur or unmount may have cancelled capture while IPC was in flight.
      if (capture.current !== action)
        await call("host.shortcuts.capture", { active: false });
    } catch {
      stop();
      setMessage(t("shortcuts.saveError"));
    }
  }
  function save(shortcuts: ShortcutOverrides) {
    stop();
    startTransition(async () => {
      try {
        await setSettings({ shortcuts });
        setMessage(t("shortcuts.saved"));
      } catch {
        setMessage(t("shortcuts.saveError"));
      }
    });
  }

  return (
    <section
      id="keyboard-shortcuts"
      data-shortcut-recording={recording ? "true" : undefined}
    >
      <SectionTitle>{t("shortcuts.title")}</SectionTitle>
      <p className="text-muted-foreground mb-3 text-sm">
        {t("shortcuts.hint")}
      </p>
      <div>
        {shortcutActions.map((action) => (
          <div className="shortcut-row" key={action}>
            <span>{t(labels[action])}</span>
            <Button
              variant="outline"
              size="sm"
              className="shortcut-binding"
              disabled={pending}
              aria-label={`${t("shortcuts.edit")}: ${t(labels[action])}`}
              aria-pressed={recording === action}
              aria-describedby="shortcut-status"
              onClick={() =>
                recording === action ? stop() : void begin(action)
              }
              onBlur={() => {
                if (capture.current === action) stop();
              }}
              onKeyDown={(event) => {
                if (capture.current !== action) return;
                if (event.key === "Tab") {
                  stop();
                  return;
                }
                event.preventDefault();
                event.stopPropagation();
                if (event.key === "Escape") {
                  stop();
                  return;
                }
                if (
                  event.repeat ||
                  ["Meta", "Control", "Shift", "Alt"].includes(event.key)
                )
                  return;
                const binding = shortcutFromEvent(event, platform);
                const problem = binding ? shortcutProblem(binding) : "invalid";
                if (problem) {
                  setMessage(t(`shortcuts.${problem}`));
                  return;
                }
                const conflict = shortcutActions.find(
                  (other) => other !== action && bindings[other] === binding,
                );
                if (conflict) {
                  setMessage(
                    `${t("shortcuts.conflict")} ${t(labels[conflict])}`,
                  );
                  return;
                }
                save({ ...settings?.shortcuts, [action]: binding });
              }}
            >
              <kbd>
                {recording === action
                  ? t("shortcuts.recording")
                  : formatShortcut(bindings[action], platform) ||
                    t("shortcuts.unassigned")}
              </kbd>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={pending || bindings[action] === null}
              aria-label={`${t("shortcuts.clear")}: ${t(labels[action])}`}
              onClick={() => save({ ...settings?.shortcuts, [action]: null })}
            >
              {t("shortcuts.clear")}
            </Button>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <p
          id="shortcut-status"
          role="status"
          className="text-muted-foreground text-xs"
        >
          {message ||
            (recording
              ? t("shortcuts.cancelHint")
              : t("shortcuts.platformHint"))}
        </p>
        <Button
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() => save({})}
        >
          {t("shortcuts.reset")}
        </Button>
      </div>
    </section>
  );
}
