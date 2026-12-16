import type { Sql } from "./common.ts";
import type { SecretStore } from "./secrets.ts";

export function supabaseSecrets(sql: Sql): SecretStore {
  return {
    async get(ref) {
      const [row] =
        await sql`select decrypted_secret from vault.decrypted_secrets where name = ${ref}`;
      return row ? JSON.parse(row.decrypted_secret) : null;
    },
    async put(ref, keys) {
      const [row] = await sql`select id from vault.secrets where name = ${ref}`;
      const value = JSON.stringify(keys);
      if (row) await sql`select vault.update_secret(${row.id}, ${value})`;
      else await sql`select vault.create_secret(${value}, ${ref})`;
    },
  };
}
