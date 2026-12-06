import { hasS3Config, isDemoMode } from "@/lib/env";
import { S3StorageProvider } from "./s3";
import { MockStorageProvider } from "./mock-storage";
import type { StorageProvider } from "./types";

export function getStorageProvider(): StorageProvider {
  if (hasS3Config()) {
    return new S3StorageProvider();
  }
  if (isDemoMode() || process.env.NODE_ENV === "test") {
    return new MockStorageProvider();
  }
  throw new Error(
    "Object storage provider is not configured. Set S3_* environment variables in production."
  );
}

export type { StorageProvider } from "./types";
