import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { AwsClient } from "aws4fetch";
import { fail, type Sql } from "../supabase/functions/common.ts";
import type { ObjectStore } from "../supabase/functions/object-store.ts";
import type { SecretStore } from "../supabase/functions/secrets.ts";
import { neonBucket } from "../src/shared/workspace.ts";

export const uploadLifetime = 300;
const storageOrigin = process.env.AWS_ENDPOINT_URL_S3!;
const client = new AwsClient({
  service: "s3",
  region: process.env.AWS_REGION!,
  accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  retries: 1,
});

function objectUrl(id: string, staging: boolean) {
  return `${storageOrigin}/${neonBucket}/${staging ? "staging" : "evidence"}/${id}`;
}

export async function uploadUrl(id: string, size: number) {
  const url = new URL(objectUrl(id, true));
  url.searchParams.set("X-Amz-Expires", String(uploadLifetime));
  const signed = await client.sign(url, {
    method: "PUT",
    headers: { "content-length": String(size) },
    aws: { signQuery: true, allHeaders: true },
  });
  return signed.url;
}

async function remove(id: string, staging: boolean) {
  const response = await client.fetch(objectUrl(id, staging), {
    method: "DELETE",
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok && response.status !== 404)
    fail(502, "EVIDENCE_CLEANUP_FAILED");
}

export const storage: ObjectStore = {
  read(id, staging = false) {
    return client.fetch(objectUrl(id, staging), {
      redirect: "error",
      signal: AbortSignal.timeout(25_000),
    });
  },
  async publish(id, bytes) {
    const result = await client.fetch(objectUrl(id, false), {
      method: "PUT",
      body: bytes,
      redirect: "error",
      signal: AbortSignal.timeout(25_000),
    });
    if (!result.ok) fail(502, "EVIDENCE_TRANSFER_FAILED");
  },
  async remove(ids) {
    for (const id of ids)
      await Promise.all([remove(id, true), remove(id, false)]);
  },
  clearStaging(id) {
    return remove(id, true);
  },
};

const key = Buffer.from(process.env.OPENDRAM_ENCRYPTION_KEY!, "hex");

export function secrets(sql: Sql): SecretStore {
  return {
    async get(ref) {
      const [row] =
        await sql`select value from opendram.encrypted_secrets where ref = ${ref}`;
      if (!row) return null;
      const bytes: Buffer = row.value;
      const cipher = createDecipheriv(
        "aes-256-gcm",
        key,
        bytes.subarray(0, 12),
      );
      cipher.setAAD(Buffer.from(ref));
      cipher.setAuthTag(bytes.subarray(12, 28));
      return JSON.parse(
        Buffer.concat([
          cipher.update(bytes.subarray(28)),
          cipher.final(),
        ]).toString("utf8"),
      );
    },
    async put(ref, keys) {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(Buffer.from(ref));
      const encrypted = Buffer.concat([
        cipher.update(JSON.stringify(keys)),
        cipher.final(),
      ]);
      const value = Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
      await sql`insert into opendram.encrypted_secrets (ref, value) values (${ref}, ${value})
        on conflict (ref) do update set value = excluded.value`;
    },
  };
}

export async function verifyStorage() {
  const response = await client.fetch(
    `${storageOrigin}/${neonBucket}?list-type=2&max-keys=1`,
    {
      method: "GET",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    },
  );
  if (!response.ok) fail(503, "NEON_STORAGE_UNAVAILABLE");
}
