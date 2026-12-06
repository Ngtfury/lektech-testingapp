import type { StorageProvider } from "./types";

export class MockStorageProvider implements StorageProvider {
  readonly name = "mock" as const;

  async putObject(_storageKey: string, _body: Buffer, _contentType: string): Promise<void> {
    void _storageKey;
    void _body;
    void _contentType;
  }

  async getSignedPlaybackUrl(storageKey: string, ttlSeconds = 300): Promise<string> {
    const expires = Date.now() + ttlSeconds * 1000;
    return `/api/admin/recordings/mock-stream?key=${encodeURIComponent(storageKey)}&expires=${expires}`;
  }

  async getSignedDownloadUrl(
    storageKey: string,
    filename: string,
    ttlSeconds = 300
  ): Promise<string> {
    const expires = Date.now() + ttlSeconds * 1000;
    return `/api/admin/recordings/mock-stream?key=${encodeURIComponent(storageKey)}&download=${encodeURIComponent(filename)}&expires=${expires}`;
  }

  async deleteObject(_storageKey: string): Promise<void> {
    void _storageKey;
  }

  async healthCheck(): Promise<{ ok: boolean; details: string }> {
    return { ok: true, details: "Mock Storage Provider active (DEMO_MODE / Test)" };
  }
}
