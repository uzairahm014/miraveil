import crypto from "node:crypto";
import https from "node:https";

export type PushRecord = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

export type PushPayload = {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  url?: string;
  tag?: string;
  kind?: string;
  requireInteraction?: boolean;
};

function b64url(value: Buffer | string): string {
  return Buffer.from(value).toString("base64url");
}

function publicKey(): string {
  return (process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "").trim();
}

function privateKey(): string {
  return (process.env.VAPID_PRIVATE_KEY || "").trim();
}

export function pushConfigured(): boolean {
  return Boolean(publicKey() && privateKey());
}

/** Only send to known browser push services, never to an arbitrary URL. */
export function allowedPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    return (
      host === "fcm.googleapis.com" ||
      host === "android.googleapis.com" ||
      host === "web.push.apple.com" ||
      host === "updates.push.services.mozilla.com" ||
      host.endsWith(".push.services.mozilla.com") ||
      host.endsWith(".notify.windows.com")
    );
  } catch {
    return false;
  }
}

function vapidAuthorization(endpoint: string): string | null {
  const pub = publicKey();
  const priv = privateKey();
  if (!pub || !priv) return null;
  try {
    const raw = Buffer.from(pub, "base64url");
    if (raw.length !== 65 || raw[0] !== 4) return null;
    const x = raw.subarray(1, 33).toString("base64url");
    const y = raw.subarray(33, 65).toString("base64url");
    const key = crypto.createPrivateKey({
      format: "jwk",
      key: { kty: "EC", crv: "P-256", x, y, d: priv },
    });
    const header = b64url(JSON.stringify({ typ: "JWT", alg: "ES256" }));
    const claims = b64url(
      JSON.stringify({
        aud: new URL(endpoint).origin,
        exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
        sub: process.env.VAPID_SUBJECT || "https://miraveil.vercel.app",
      }),
    );
    const unsigned = `${header}.${claims}`;
    const signature = crypto.sign("sha256", Buffer.from(unsigned), {
      key,
      dsaEncoding: "ieee-p1363",
    });
    return `vapid t=${unsigned}.${b64url(signature)}, k=${pub}`;
  } catch {
    return null;
  }
}

function hkdf(salt: Buffer, ikm: Buffer, info: Buffer, length: number): Buffer {
  const prk = crypto.createHmac("sha256", salt).update(ikm).digest();
  const output: Buffer[] = [];
  let block = Buffer.alloc(0);
  let size = 0;
  for (let counter = 1; size < length; counter += 1) {
    block = crypto
      .createHmac("sha256", prk)
      .update(Buffer.concat([block, info, Buffer.from([counter])]))
      .digest();
    output.push(block);
    size += block.length;
  }
  return Buffer.concat(output).subarray(0, length);
}

function encryptedBody(record: PushRecord, payload: PushPayload): Buffer {
  const userPublic = Buffer.from(record.p256dh, "base64url");
  const authSecret = Buffer.from(record.auth, "base64url");
  if (userPublic.length !== 65 || userPublic[0] !== 4 || authSecret.length !== 16) {
    throw new Error("Invalid push subscription keys.");
  }
  const ephemeral = crypto.createECDH("prime256v1");
  ephemeral.generateKeys();
  const senderPublic = ephemeral.getPublicKey();
  const sharedSecret = ephemeral.computeSecret(userPublic);
  const salt = crypto.randomBytes(16);

  const authInfo = Buffer.concat([
    Buffer.from("WebPush: info\0", "utf8"),
    userPublic,
    senderPublic,
  ]);
  const ikm = hkdf(authSecret, sharedSecret, authInfo, 32);
  const contentKey = hkdf(salt, ikm, Buffer.from("Content-Encoding: aes128gcm\0", "utf8"), 16);
  const nonce = hkdf(salt, ikm, Buffer.from("Content-Encoding: nonce\0", "utf8"), 12);

  const plain = Buffer.concat([
    Buffer.from(JSON.stringify(payload), "utf8"),
    Buffer.from([2]),
  ]);
  if (plain.length > 3900) throw new Error("Push payload is too large.");

  const recordSize = Buffer.alloc(4);
  recordSize.writeUInt32BE(4096, 0);
  const header = Buffer.concat([salt, recordSize, Buffer.from([65]), senderPublic]);
  // RFC 8188 section 2.8: the AEAD additional data is a zero-length octet
  // sequence for aes128gcm records. The binary header is not authenticated by
  // AES-GCM itself.
  const cipher = crypto.createCipheriv("aes-128-gcm", contentKey, nonce);
  const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([header, ciphertext, tag]);
}

export async function sendWebPush(
  record: PushRecord,
  payload: PushPayload,
): Promise<{ ok: boolean; status: number; gone: boolean }> {
  const authorization = vapidAuthorization(record.endpoint);
  if (!authorization || !allowedPushEndpoint(record.endpoint)) return { ok: false, status: 0, gone: false };
  let body: Buffer;
  try {
    body = encryptedBody(record, payload);
  } catch {
    return { ok: false, status: 0, gone: false };
  }
  const headers: Record<string, string | number> = {
    authorization,
    "content-encoding": "aes128gcm",
    "content-type": "application/octet-stream",
    "content-length": body.length,
    ttl: 3600,
    urgency: payload.kind === "call" ? "high" : "normal",
  };
  try {
    const endpoint = new URL(record.endpoint);
    const result = await new Promise<{ status: number; ok: boolean }>((resolve, reject) => {
      const request = https.request(
        {
          hostname: endpoint.hostname,
          port: endpoint.port || 443,
          path: `${endpoint.pathname}${endpoint.search}`,
          method: "POST",
          headers,
          timeout: 6000,
        },
        (response) => {
          response.resume();
          response.on("end", () => {
            const status = response.statusCode ?? 0;
            resolve({ status, ok: status >= 200 && status < 300 });
          });
        },
      );
      request.on("timeout", () => request.destroy(new Error("Push request timed out.")));
      request.on("error", reject);
      request.write(body);
      request.end();
    });
    return {
      ok: result.ok,
      status: result.status,
      gone: result.status === 404 || result.status === 410,
    };
  } catch {
    return { ok: false, status: 0, gone: false };
  }
}
