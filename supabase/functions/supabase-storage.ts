import { fail } from "./common.ts";
import { origin, serviceHeaders } from "./runtime.ts";
import type { ObjectStore } from "./object-store.ts";

const bucketUrl = `${origin}/storage/v1/object/opendram-evidence`;

export const supabaseStorage: ObjectStore = {
  read(id) {
    return fetch(`${bucketUrl}/${id}`, {
      headers: serviceHeaders,
      signal: AbortSignal.timeout(25_000),
    });
  },
  async remove(ids) {
    if (!ids.length) return;
    const result = await fetch(bucketUrl, {
      method: "DELETE",
      headers: { ...serviceHeaders, "content-type": "application/json" },
      body: JSON.stringify({ prefixes: ids }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!result.ok) fail(502, "EVIDENCE_CLEANUP_FAILED");
  },
};
