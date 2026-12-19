/**
 * A transaction id the client can create before its first save or post, so a
 * retried post can never book a second row (the engine refuses a known id
 * with TX_ALREADY_POSTED). Same shape as the engine's ids: TX-<ULID>.
 * Dependency-free: Web Crypto exists in the renderer and in Node 19+.
 */
const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function newTxId(now: number = Date.now()): string {
  let time = "";
  let t = Math.floor(now);
  for (let i = 0; i < 10; i++) {
    time = CROCKFORD[t % 32] + time;
    t = Math.floor(t / 32);
  }
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  let rand = "";
  // 256 is a multiple of 32, so `% 32` is unbiased.
  for (const b of bytes) rand += CROCKFORD[b % 32];
  return `TX-${time}${rand}`;
}
