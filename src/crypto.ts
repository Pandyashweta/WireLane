export function bufferToHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function hexToBuffer(hex: string): ArrayBuffer {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.substring(i * 2, i * 2 + 2), 16);
  }
  return bytes.buffer;
}

/**
 * Generates a standard client-side AES-GCM 256-bit key.
 */
export async function generateAESKey(): Promise<CryptoKey> {
  return window.crypto.subtle.generateKey(
    {
      name: "AES-GCM",
      length: 256,
    },
    true,
    ["encrypt", "decrypt"]
  );
}

/**
 * Exports a CryptoKey to a Hex string.
 */
export async function exportKeyToHex(key: CryptoKey): Promise<string> {
  const raw = await window.crypto.subtle.exportKey("raw", key);
  return bufferToHex(raw);
}

/**
 * Imports a CryptoKey from a Hex string.
 */
export async function importKeyFromHex(hex: string): Promise<CryptoKey> {
  const buffer = hexToBuffer(hex);
  return window.crypto.subtle.importKey(
    "raw",
    buffer,
    { name: "AES-GCM" },
    true,
    ["encrypt", "decrypt"]
  );
}

/**
 * Builds a 12-byte IV:
 * - 8 bytes of salt (constant per session)
 * - 4 bytes of big-endian counter (monotonic, unique per message)
 */
export function buildIV(salt: Uint8Array, counter: number): Uint8Array {
  const iv = new Uint8Array(12);
  iv.set(salt, 0);
  const view = new DataView(iv.buffer);
  view.setUint32(8, counter, false); // false = big-endian
  return iv;
}

/**
 * Encrypts an ArrayBuffer using AES-GCM.
 */
export async function encryptData(
  key: CryptoKey,
  salt: Uint8Array,
  counter: number,
  data: ArrayBuffer
): Promise<ArrayBuffer> {
  const iv = buildIV(salt, counter);
  return window.crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
    },
    key,
    data
  );
}

/**
 * Decrypts an ArrayBuffer using AES-GCM.
 */
export async function decryptData(
  key: CryptoKey,
  salt: Uint8Array,
  counter: number,
  encryptedData: ArrayBuffer
): Promise<ArrayBuffer> {
  const iv = buildIV(salt, counter);
  return window.crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv,
    },
    key,
    encryptedData
  );
}

/**
 * Encrypts any JSON-serializable object into an ArrayBuffer.
 */
export async function encryptJSON(
  key: CryptoKey,
  salt: Uint8Array,
  counter: number,
  obj: any
): Promise<ArrayBuffer> {
  const encoder = new TextEncoder();
  const data = encoder.encode(JSON.stringify(obj));
  
  // Prepend 1-byte control tag: 1 = Control JSON message
  const payload = new Uint8Array(1 + data.byteLength);
  payload[0] = 1;
  payload.set(data, 1);
  
  return encryptData(key, salt, counter, payload.buffer);
}

/**
 * Decrypts an ArrayBuffer back into its JSON-serializable object.
 */
export async function decryptJSON(
  key: CryptoKey,
  salt: Uint8Array,
  counter: number,
  encryptedData: ArrayBuffer
): Promise<any> {
  const decryptedBuffer = await decryptData(key, salt, counter, encryptedData);
  const payload = new Uint8Array(decryptedBuffer);
  // Support both tagged and untagged for compatibility
  const data = payload[0] === 1 ? payload.subarray(1) : payload;
  const decoder = new TextDecoder();
  return JSON.parse(decoder.decode(data));
}
