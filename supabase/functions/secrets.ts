import { AsyncLocalStorage } from "node:async_hooks";

export class SecretsUnavailableError extends Error {}

export type Keys = { appToken: string; appSecret: string };

export interface SecretStore {
  get(ref: string): Promise<Keys | null>;
  put(ref: string, keys: Keys): Promise<void>;
}

const context = new AsyncLocalStorage<SecretStore>();

export function withSecretStore<T>(
  store: SecretStore,
  operation: () => Promise<T>,
) {
  return context.run(store, operation);
}

export function secretsAvailable() {
  return Boolean(context.getStore());
}

export async function getSecret(ref: string) {
  return (await context.getStore()?.get(ref)) ?? null;
}

export async function putSecret(ref: string, keys: Keys) {
  const store = context.getStore();
  if (!store) throw new SecretsUnavailableError();
  await store.put(ref, keys);
}
