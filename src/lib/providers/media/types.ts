export interface MediaTokenResult {
  token: string;
  roomName: string;
  wsUrl: string;
  expiresAt: string;
  isDemoSimulation?: boolean;
}

export interface StartRecordingParams {
  roomName: string;
  organizationId: string;
  examId: string;
  attemptId: string;
  recordingId: string;
  segmentDurationSeconds?: number;
}

export interface RecordingJobHandle {
  egressJobId: string;
  storagePrefix: string;
  status: "STARTING" | "RECORDING" | "STOPPED" | "FAILED";
  isDemoSimulation?: boolean;
}

export interface MediaProvider {
  readonly name: "livekit" | "mock";
  createStudentToken(params: {
    roomName: string;
    studentId: string;
    studentName: string;
    ttlSeconds?: number;
  }): Promise<MediaTokenResult>;
  createProctorToken(params: {
    roomName: string;
    proctorId: string;
    proctorName: string;
    ttlSeconds?: number;
  }): Promise<MediaTokenResult>;
  startRecording(params: StartRecordingParams): Promise<RecordingJobHandle>;
  stopRecording(egressJobId: string): Promise<void>;
  verifyWebhook(rawBody: string, authHeader: string): Promise<{
    event: string;
    id: string;
    roomName?: string;
    egressId?: string;
    raw: unknown;
  }>;
  healthCheck(): Promise<{ ok: boolean; details: string }>;
}
