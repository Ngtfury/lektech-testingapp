export interface StorageProvider {
  readonly name: "s3" | "mock";
  putObject(storageKey: string, body: Buffer, contentType: string): Promise<void>;
  getSignedPlaybackUrl(storageKey: string, ttlSeconds?: number): Promise<string>;
  getSignedDownloadUrl(storageKey: string, filename: string, ttlSeconds?: number): Promise<string>;
  deleteObject(storageKey: string): Promise<void>;
  healthCheck(): Promise<{ ok: boolean; details: string }>;
}
