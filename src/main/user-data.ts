import { app } from "electron";
import { existsSync } from "node:fs";
import path from "node:path";

/** A display-name change must not strand account history, sessions, or settings. */
export function preserveUserData(): void {
  const current = app.getPath("userData");
  // Respect explicit profiles and an already established new-brand profile.
  if (path.basename(current) !== "Open Dram") return;
  const files = ["settings.json", "account.json", "auth.bin", "recents.json"];
  if (files.some((file) => existsSync(path.join(current, file)))) return;
  const legacy = path.join(app.getPath("appData"), "RegTech");
  if (existsSync(legacy)) app.setPath("userData", legacy);
}
