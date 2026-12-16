export const evidenceLimit = 50 * 1024 * 1024;

export interface ObjectStore {
  read(id: string, staging?: boolean): Promise<Response>;
  remove(ids: string[]): Promise<void>;
  publish?(id: string, bytes: Uint8Array): Promise<void>;
  clearStaging?(id: string): Promise<void>;
}
