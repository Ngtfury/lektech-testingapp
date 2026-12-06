import { NextResponse } from "next/server";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { getEnv, hasS3Config } from "@/lib/env";
import { getStorageProvider } from "@/lib/providers/storage";

const snapshotSchema = z.object({
  dataUrl: z.string().startsWith("data:image/").max(150_000),
});

const globalSnapshots = globalThis as unknown as {
  __lektechSnapshots?: Map<string, { dataUrl: string; updatedAt: string }>;
};
const latestSnapshots =
  globalSnapshots.__lektechSnapshots ??
  (globalSnapshots.__lektechSnapshots = new Map());

export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const auth = await requireApiRole(["STUDENT"]);
  if ("error" in auth) return auth.error;

  const { attemptId } = await context.params;
  const parsed = snapshotSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid snapshot" }, { status: 400 });
  }

  const entry = {
    dataUrl: parsed.data.dataUrl,
    updatedAt: new Date().toISOString(),
  };
  latestSnapshots.set(attemptId, entry);

  if (hasS3Config()) {
    const base64 = parsed.data.dataUrl.split(",")[1];
    if (base64) {
      await getStorageProvider()
        .putObject(
          `live-snapshots/${attemptId}.jpg`,
          Buffer.from(base64, "base64"),
          "image/jpeg"
        )
        .catch(() => {});
    }
  }

  return NextResponse.json({ ok: true, updatedAt: entry.updatedAt });
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const auth = await requireApiRole(["SUPER_ADMIN", "EXAMINER", "PROCTOR"]);
  if ("error" in auth) return auth.error;

  const { attemptId } = await context.params;
  const cached = latestSnapshots.get(attemptId);
  if (cached) {
    return NextResponse.json(cached);
  }

  // Fallback to R2 object read -> dataUrl (avoids browser CORS issues with R2 presigned URLs)
  if (hasS3Config()) {
    try {
      const env = getEnv();
      const client = new S3Client({
        region: env.S3_REGION || "auto",
        endpoint: env.S3_ENDPOINT || undefined,
        forcePathStyle: Boolean(env.S3_ENDPOINT),
        credentials: {
          accessKeyId: env.S3_ACCESS_KEY_ID ?? "",
          secretAccessKey: env.S3_SECRET_ACCESS_KEY ?? "",
        },
      });
      const res = await client.send(
        new GetObjectCommand({
          Bucket: env.S3_BUCKET,
          Key: `live-snapshots/${attemptId}.jpg`,
        })
      );
      if (res.Body) {
        const bytes = await res.Body.transformToByteArray();
        const dataUrl = `data:image/jpeg;base64,${Buffer.from(bytes).toString("base64")}`;
        return NextResponse.json({ dataUrl, updatedAt: new Date().toISOString() });
      }
    } catch {
      // Not available yet
    }
  }

  return NextResponse.json({ dataUrl: null, updatedAt: null });
}
