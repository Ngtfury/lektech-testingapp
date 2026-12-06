import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getEnv } from "@/lib/env";
import type { StorageProvider } from "./types";

export class S3StorageProvider implements StorageProvider {
  readonly name = "s3" as const;

  private getClient() {
    const env = getEnv();
    if (!env.S3_BUCKET || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY) {
      throw new Error("S3 / Cloudflare R2 storage credentials are not configured");
    }
    return {
      bucket: env.S3_BUCKET,
      client: new S3Client({
        region: env.S3_REGION || "auto",
        endpoint: env.S3_ENDPOINT || undefined,
        forcePathStyle: Boolean(env.S3_ENDPOINT),
        credentials: {
          accessKeyId: env.S3_ACCESS_KEY_ID,
          secretAccessKey: env.S3_SECRET_ACCESS_KEY,
        },
      }),
    };
  }

  async putObject(
    storageKey: string,
    body: Buffer,
    contentType: string
  ): Promise<void> {
    const { client, bucket } = this.getClient();
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: storageKey,
        Body: body,
        ContentType: contentType,
      })
    );
  }

  async getSignedPlaybackUrl(storageKey: string, ttlSeconds = 300): Promise<string> {
    const { client, bucket } = this.getClient();
    const command = new GetObjectCommand({ Bucket: bucket, Key: storageKey });
    return getSignedUrl(client, command, { expiresIn: ttlSeconds });
  }

  async getSignedDownloadUrl(
    storageKey: string,
    filename: string,
    ttlSeconds = 300
  ): Promise<string> {
    const { client, bucket } = this.getClient();
    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: storageKey,
      ResponseContentDisposition: `attachment; filename="${filename.replace(/[^a-zA-Z0-9._-]/g, "_")}"`,
    });
    return getSignedUrl(client, command, { expiresIn: ttlSeconds });
  }

  async deleteObject(storageKey: string): Promise<void> {
    const { client, bucket } = this.getClient();
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: storageKey }));
  }

  async healthCheck(): Promise<{ ok: boolean; details: string }> {
    try {
      const { client, bucket } = this.getClient();
      await client.send(new HeadBucketCommand({ Bucket: bucket }));
      return { ok: true, details: `Cloudflare R2 / S3 bucket ${bucket} reachable` };
    } catch (err) {
      return {
        ok: false,
        details: err instanceof Error ? err.message : "R2 / S3 unreachable",
      };
    }
  }
}
