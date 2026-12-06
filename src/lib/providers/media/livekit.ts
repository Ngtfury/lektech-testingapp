import {
  AccessToken,
  EgressClient,
  EncodedFileType,
  SegmentedFileOutput,
  SegmentedFileProtocol,
  WebhookReceiver,
} from "livekit-server-sdk";
import { getEnv } from "@/lib/env";
import type {
  MediaProvider,
  MediaTokenResult,
  RecordingJobHandle,
  StartRecordingParams,
} from "./types";

export class LiveKitMediaProvider implements MediaProvider {
  readonly name = "livekit" as const;

  private getCredentials() {
    const env = getEnv();
    if (!env.NEXT_PUBLIC_LIVEKIT_URL || !env.LIVEKIT_API_KEY || !env.LIVEKIT_API_SECRET) {
      throw new Error("LiveKit credentials are not configured");
    }
    return {
      wsUrl: env.NEXT_PUBLIC_LIVEKIT_URL,
      httpUrl: env.NEXT_PUBLIC_LIVEKIT_URL.replace(/^wss:\/\//, "https://").replace(/^ws:\/\//, "http://"),
      apiKey: env.LIVEKIT_API_KEY,
      apiSecret: env.LIVEKIT_API_SECRET,
    };
  }

  async createStudentToken(params: {
    roomName: string;
    studentId: string;
    studentName: string;
    ttlSeconds?: number;
  }): Promise<MediaTokenResult> {
    const { wsUrl, apiKey, apiSecret } = this.getCredentials();
    const ttl = params.ttlSeconds ?? 3600;
    const at = new AccessToken(apiKey, apiSecret, {
      identity: `student-${params.studentId}`,
      name: params.studentName,
      ttl,
    });
    at.addGrant({
      roomJoin: true,
      room: params.roomName,
      canPublish: true,
      canSubscribe: false, // Students must NEVER watch other students
      canPublishData: false,
    });

    return {
      token: await at.toJwt(),
      roomName: params.roomName,
      wsUrl,
      expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
    };
  }

  async createProctorToken(params: {
    roomName: string;
    proctorId: string;
    proctorName: string;
    ttlSeconds?: number;
  }): Promise<MediaTokenResult> {
    const { wsUrl, apiKey, apiSecret } = this.getCredentials();
    const ttl = params.ttlSeconds ?? 900; // Short-lived 15-min viewing token
    const at = new AccessToken(apiKey, apiSecret, {
      identity: `proctor-${params.proctorId}`,
      name: params.proctorName,
      ttl,
    });
    at.addGrant({
      roomJoin: true,
      room: params.roomName,
      canPublish: false,
      canSubscribe: true,
      hidden: true,
    });

    return {
      token: await at.toJwt(),
      roomName: params.roomName,
      wsUrl,
      expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
    };
  }

  async startRecording(params: StartRecordingParams): Promise<RecordingJobHandle> {
    const { httpUrl, apiKey, apiSecret } = this.getCredentials();
    const env = getEnv();
    const client = new EgressClient(httpUrl, apiKey, apiSecret);

    const storagePrefix = `organizations/${params.organizationId}/exams/${params.examId}/attempts/${params.attemptId}/recordings/${params.recordingId}/`;

    const segmentOutput = new SegmentedFileOutput({
      protocol: SegmentedFileProtocol.HLS_PROTOCOL,
      filenamePrefix: `${storagePrefix}segment`,
      playlistName: "playlist.m3u8",
      livePlaylistName: "live.m3u8",
      segmentDuration: params.segmentDurationSeconds ?? 10, // Reliable 10s HLS segments grouped into 180s timeline intervals
      output: env.S3_BUCKET
        ? {
            case: "s3",
            value: {
              accessKey: env.S3_ACCESS_KEY_ID ?? "",
              secret: env.S3_SECRET_ACCESS_KEY ?? "",
              bucket: env.S3_BUCKET,
              region: env.S3_REGION,
              endpoint: env.S3_ENDPOINT ?? "",
              forcePathStyle: Boolean(env.S3_ENDPOINT),
            },
          }
        : undefined,
    });

    void EncodedFileType;

    const info = await client.startRoomCompositeEgress(
      params.roomName,
      { segments: segmentOutput },
      { layout: "grid" }
    );

    return {
      egressJobId: info.egressId,
      storagePrefix,
      status: "RECORDING",
    };
  }

  async stopRecording(egressJobId: string): Promise<void> {
    const { httpUrl, apiKey, apiSecret } = this.getCredentials();
    const client = new EgressClient(httpUrl, apiKey, apiSecret);
    await client.stopEgress(egressJobId);
  }

  async verifyWebhook(rawBody: string, authHeader: string) {
    const { apiKey, apiSecret } = this.getCredentials();
    const receiver = new WebhookReceiver(apiKey, apiSecret);
    const event = await receiver.receive(rawBody, authHeader);
    return {
      event: event.event,
      id: event.id,
      roomName: event.room?.name,
      egressId: event.egressInfo?.egressId,
      raw: event,
    };
  }

  async healthCheck(): Promise<{ ok: boolean; details: string }> {
    try {
      this.getCredentials();
      return { ok: true, details: "LiveKit credentials configured" };
    } catch (err) {
      return {
        ok: false,
        details: err instanceof Error ? err.message : "LiveKit not configured",
      };
    }
  }
}
