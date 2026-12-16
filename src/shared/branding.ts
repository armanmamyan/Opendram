// Keep the previous scheme as an alias so existing installations can sign in.
export const desktopProtocolSchemes = ["opendram", "regtech"] as const;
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
