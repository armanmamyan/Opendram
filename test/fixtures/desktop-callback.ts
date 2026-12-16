/**
 * Fixture: a copy of the website's sign-in redirect guard (the hosted
 * `/desktop/sign-in` route in the Open Dram website, which lives in a separate
 * repository). The website sends the desktop app back to one of these
 * destinations only. branding.test.mjs checks that every destination the
 * website may return is one the app registers and parses; keep this copy in
 * step with the website.
 */
const currentCallback = "opendram://auth/callback";
// Older desktop releases still send this destination during hosted sign-in.
const legacyCallback = "regtech://auth/callback";
export function desktopCallback(value: unknown): string {
  return value === currentCallback || value === legacyCallback
    ? value
    : currentCallback;
}
