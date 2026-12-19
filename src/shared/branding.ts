export const desktopProtocolSchemes = ["opendram"] as const;
export function isDesktopProtocol(raw: string): boolean {
  try {
    const url = new URL(raw);
    return desktopProtocolSchemes.some(
      (scheme) => url.protocol === `${scheme}:`,
    );
  } catch {
    return false;
  }
}
