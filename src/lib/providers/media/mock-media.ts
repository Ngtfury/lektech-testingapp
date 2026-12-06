import { createHmac, randomUUID } from "crypto";
import type {
  MediaProvider,
  MediaTokenResult,
  RecordingJobHandle,
  StartRecordingParams,
} from "./types";

export class MockMediaProvider implements MediaProvider {
  readonly name = "mock" as const;

  async createStudentToken(params: {
    roomName: string;
    studentId: string;
    studentName: string;
    ttlSeconds?: number;
  }): Promise<MediaTokenResult> {
    const ttl = params.ttlSeconds ?? 3600;
    return {
      token: `mock-livekit-student-${params.studentId}-${randomUUID()}`,
      roomName: params.roomName,
      wsUrl: "wss://mock.livekit.local",
      expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
      isDemoSimulation: true,
    };
  }

  async createProctorToken(params: {
    roomName: string;
    proctorId: string;
    proctorName: string;
    ttlSeconds?: number;
  }): Promise<MediaTokenResult> {
    const ttl = params.ttlSeconds ?? 900;
    return {
      token: `mock-livekit-proctor-${params.proctorId}-${randomUUID()}`,
      roomName: params.roomName,
      wsUrl: "wss://mock.livekit.local",
      expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
      isDemoSimulation: true,
    };
  }

  async startRecording(params: StartRecordingParams): Promise<RecordingJobHandle> {
    return {
      egressJobId: `mock-egress-${randomUUID()}`,
      storagePrefix: `organizations/${params.organizationId}/exams/${params.examId}/attempts/${params.attemptId}/recordings/${params.recordingId}/`,
      status: "RECORDING",
      isDemoSimulation: true,
    };
  }

  async stopRecording(_egressJobId: string): Promise<void> {
    void _egressJobId;
  }

  async verifyWebhook(rawBody: string, authHeader: string) {
    const expected = createHmac("sha256", "mock-webhook-secret")
      .update(rawBody)
      .digest("hex");
    if (authHeader !== `Bearer ${expected}` && authHeader !== "mock-valid-signature") {
      throw new Error("Invalid webhook signature");
    }
    const parsed = JSON.parse(rawBody) as {
      event: string;
      id: string;
      roomName?: string;
      egressId?: string;
    };
    return {
      event: parsed.event,
      id: parsed.id,
      roomName: parsed.roomName,
      egressId: parsed.egressId,
      raw: parsed,
    };
  }

  async healthCheck(): Promise<{ ok: boolean; details: string }> {
    return {
      ok: true,
      details: "Mock Media Provider active (DEMO_MODE / Test)",
    };
  }
}
