export type ConnectionStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "transferring"
  | "completed"
  | "failed";

export interface FileMetadata {
  name: string;
  size: number;
  type: string;
}

export interface QueueItem {
  id: string;
  file: File;
  name: string;
  size: number;
  type: string;
  status: "pending" | "sending" | "completed" | "failed";
  progress: number; // 0 to 100
  error?: string;
}

export interface IncomingFileItem {
  id: string;
  name: string;
  size: number;
  type: string;
  status: "pending" | "receiving" | "completed" | "failed";
  progress: number; // 0 to 100
}

export interface TransferStats {
  bytesTransferred: number;
  totalBytes: number;
  speed: number; // Bytes per second
  eta: number | null; // Seconds remaining
}

export interface SignalingMessage {
  type: "join-room" | "signal" | "paired" | "waiting-for-peer" | "error" | "peer-disconnected";
  roomId?: string;
  role?: "sender" | "receiver";
  data?: any; // SDP offer/answer/ICE candidates
  message?: string;
  reason?: string;
}

export interface EncryptionKeys {
  rawKey: string; // Base64 or Hex representation for the URL hash
  cryptoKey: CryptoKey;
  salt: Uint8Array; // 8-byte session salt
}
