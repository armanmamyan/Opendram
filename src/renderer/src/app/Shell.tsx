import {
  resolveShortcuts,
  shortcutActions,
  shortcutFromEvent,
} from "../../../shared/shortcuts";
import { platform } from "../lib/casp";
import {
  useCallback,
  useEffect,
  useState,
  useRef,
  type ReactNode,
} from "react";
import { useApp } from "../lib/store";
import { useRouter } from "../lib/router";
import { useVaultSwitch } from "../lib/useVaultSwitch";
import { TitleBar } from "./TitleBar";
import { Sidebar } from "./Sidebar";
import { CommandPalette } from "./CommandPalette";
import { createTarget } from "./create-target";

export function Shell({ children }: { children: ReactNode }) {
  const [palette, setPalette] = useState(false);
  const [mode, setMode] = useState<"commands" | "search">("commands");
  const { menuCommand, closeVault, settings } = useApp();
  const { navigate, route, back, forward } = useRouter();
  const { openFolder } = useVaultSwitch();
  const handledMenu = useRef<number | null>(null);
  const head = route.segments[0];
  const createPath = createTarget(head)?.path ?? null;
  const openPalette = (next: "commands" | "search") => {
    setMode(next);
    setPalette(true);
  };
  const dispatch = useCallback(
    (command: string) => {
      if (document.querySelector('[data-shortcut-recording], [role="dialog"]'))
        return;
      switch (command) {
        case "record.new":
          if (createPath) navigate(createPath);
          break;
        case "palette":
          setMode("search");
          setPalette(true);
          break;
        case "tx.new":
          navigate("/transactions/new");
          break;
        case "subject.new":
          navigate("/subjects?new=1");
          break;
        case "vault.open":
          void openFolder();
          break;
        case "vault.close":
          void closeVault();
          break;
        case "settings":
          navigate("/settings");
          break;
        case "nav.users":
          navigate("/subjects");
          break;
        case "nav.wallets":
          navigate("/wallets");
          break;
        case "nav.transactions":
          navigate("/transactions");
          break;
        case "nav.cases":
          navigate("/cases");
          break;
        case "nav.orders":
          navigate("/orders");
          break;
        case "nav.rates":
          navigate("/rates");
          break;
        case "tour":
          navigate("/?tour=1");
          break;
        case "help.ai":
          navigate("/help?section=ai");
          break;
      }
    },
    [navigate, closeVault, createPath, openFolder],
  );
  useEffect(() => {
    const bindings = resolveShortcuts(settings?.shortcuts);
    const onKey = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.repeat ||
        e.isComposing ||
        document.querySelector('[data-shortcut-recording], [role="dialog"]')
      )
        return;
      // History: ⌘[ / ⌘] on macOS, Alt+← / Alt+→ elsewhere.
      const historyKey =
        platform === "darwin"
          ? e.metaKey && !e.shiftKey && !e.altKey && !e.ctrlKey
            ? e.key === "["
              ? "back"
              : e.key === "]"
                ? "forward"
                : null
            : null
          : e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey
            ? e.key === "ArrowLeft"
              ? "back"
              : e.key === "ArrowRight"
                ? "forward"
                : null
            : null;
      if (historyKey) {
        e.preventDefault();
        if (historyKey === "back") back();
        else forward();
        return;
      }
      const binding = shortcutFromEvent(e, platform);
      const action =
        binding &&
        shortcutActions.find((action) => bindings[action] === binding);
      if (action) {
        e.preventDefault();
        dispatch(action);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dispatch, settings?.shortcuts, back, forward]);
  useEffect(() => {
    // Mouse side buttons.
    const onMouse = (e: MouseEvent) => {
      if (e.button === 3) back();
      else if (e.button === 4) forward();
    };
    window.addEventListener("mouseup", onMouse);
    return () => window.removeEventListener("mouseup", onMouse);
  }, [back, forward]);
  useEffect(() => {
    if (!menuCommand || handledMenu.current === menuCommand.id) return;
    handledMenu.current = menuCommand.id;
    dispatch(menuCommand.command);
  }, [menuCommand, dispatch]);
  return (
    <div className="desktop-shell">
      <aside className="desktop-sidebar">
        <Sidebar onSearch={() => openPalette("search")} />
      </aside>
      <div className="desktop-workspace">
        <TitleBar onOpenPalette={() => openPalette("commands")} />
        <main id="main" className="desktop-main">
          {children}
        </main>
      </div>
      <CommandPalette open={palette} mode={mode} onOpenChange={setPalette} />
    </div>
  );
}
