import { aiDriver, type AiProvider } from "../../../../shared/ai";

/** What to run in a terminal, aimed at this provider's own folder if it has one. */
export function signInCommand(provider: AiProvider): string {
  const { home, signInCommand: command } = aiDriver(provider.driver);
  if (!home || !provider.homePath) return command;
  // $HOME instead of ~, which quotes would keep from expanding.
  const folder = provider.homePath.replace(/^~(?=[\\/])/, "$HOME");
  return navigator.userAgent.includes("Windows")
    ? `$env:${home.env}="${folder}"; ${command}`
    : `${home.env}="${folder}" ${command}`;
}
