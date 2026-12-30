import crypto from "crypto";
import { timingSafeEqualStr } from "./security";

function deriveKey(purpose: string): Buffer {
  const secret =
    process.env.MFA_ENCRYPTION_KEY ||
    process.env.SESSION_COOKIE_SECRET ||
    "";

  if (!secret || secret.length < 16) {
    throw new Error("SESSION_COOKIE_SECRET (min 16 chars) is required for MFA cryptography.");
  }

  return crypto
    .createHash("sha256")
    .update(`${purpose}:${secret}`, "utf8")
    .digest();
}

export function encryptSecret(plaintext: string): string {
  const key = deriveKey("totp-aes256gcm");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptSecret(payload: string): string | null {
  try {
    const parts = payload.split(".");
    if (parts.length !== 3) return null;
    const [ivB64, tagB64, dataB64] = parts;
    const key = deriveKey("totp-aes256gcm");
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(ivB64, "base64url")
    );
    decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64url")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

export function signMfaCookieValue(sessionId: string): string {
  const key = deriveKey("mfa-cookie-hmac");
  const mac = crypto.createHmac("sha256", key).update(sessionId, "utf8").digest("base64url");
  return `${sessionId}.${mac}`;
}

export function verifyMfaCookieValue(cookieValue: string): string | null {
  try {
    const dot = cookieValue.indexOf(".");
    if (dot <= 0) return null;
    const sessionId = cookieValue.slice(0, dot);
    const providedMac = cookieValue.slice(dot + 1);
    if (!/^[a-zA-Z0-9_-]{16,80}$/.test(sessionId) || providedMac.length < 20) {
      return null;
    }
    const key = deriveKey("mfa-cookie-hmac");
    const expectedMac = crypto.createHmac("sha256", key).update(sessionId, "utf8").digest("base64url");
    if (!timingSafeEqualStr(providedMac, expectedMac)) return null;
    return sessionId;
  } catch {
    return null;
  }
}

export function generateBackupCodes(count = 8): string[] {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    let raw = "";
    for (let j = 0; j < 8; j++) {
      raw += alphabet[crypto.randomInt(0, alphabet.length)];
    }
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4)}`);
  }
  return codes;
}

export function hashBackupCode(uid: string, code: string): string {
  const normalized = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return crypto.createHash("sha256").update(`backup:${uid}:${normalized}`, "utf8").digest("hex");
}

export function hashOtp(scope: string, code: string): string {
  return crypto.createHash("sha256").update(`otp:${scope}:${code.trim()}`, "utf8").digest("hex");
}

export function generateTokenHex(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("hex");
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function getIpPrefix(ip: string): string {
  if (!ip || ip === "unknown") return "unknown";
  if (ip.includes(":")) {
    return ip.split(":").slice(0, 4).join(":");
  }
  return ip.split(".").slice(0, 3).join(".");
}
