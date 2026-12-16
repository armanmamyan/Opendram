export interface CaspBridge {
  invoke(op: string, payload?: unknown): Promise<unknown>;
  on(handler: (msg: unknown) => void): () => void;
  pathForFile(file: File): string;
  platform: string;
}

declare global {
  interface Window {
    casp?: CaspBridge;
  }
}
