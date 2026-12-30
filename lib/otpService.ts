import crypto from "crypto";
import { sha256Hex, timingSafeEqualStr } from "./security";

/**
 * Mobile OTP Service using Renflair WhatsApp/SMS Gateway.
 * Hardened: CSPRNG codes, hashed storage, cooldowns, attempt lockouts, no hardcoded keys or backdoors.
 */

const DEFAULT_COUNTRY = "91";
const OTP_TTL_MS = 5 * 60 * 1000;
const EMAIL_OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;
const MAX_VERIFY_ATTEMPTS = 5;

interface OtpRecord {
  hash: string;
  expiresAt: number;
  sentAt: number;
  attempts: number;
}

const otpStore = new Map<string, OtpRecord>();
const emailOtpStore = new Map<string, OtpRecord>();

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, "").slice(-10);
}

export async function sendMobileOtp(
  phone: string
): Promise<{ success: boolean; message: string }> {
  const apiKey = process.env.RENFLAIR_API_KEY;
  if (!apiKey) {
    return {
      success: false,
      message: "SMS/WhatsApp gateway is not configured on the server.",
    };
  }

  const cleanPhone = normalizePhone(phone);
  if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
    return { success: false, message: "Enter a valid 10-digit Indian mobile number." };
  }

  const existing = otpStore.get(cleanPhone);
  if (existing && Date.now() - existing.sentAt < RESEND_COOLDOWN_MS) {
    return {
      success: false,
      message: "Please wait before requesting another verification code.",
    };
  }

  const otp = crypto.randomInt(100000, 1000000).toString();
  otpStore.set(cleanPhone, {
    hash: sha256Hex(`${cleanPhone}:${otp}`),
    expiresAt: Date.now() + OTP_TTL_MS,
    sentAt: Date.now(),
    attempts: 0,
  });

  const url = new URL("https://whatsapp.renflair.in/V1.php");
  url.searchParams.set("API", apiKey);
  url.searchParams.set("PHONE", cleanPhone);
  url.searchParams.set("OTP", otp);
  url.searchParams.set("COUNTRY", DEFAULT_COUNTRY);

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(url.toString(), {
      method: "GET",
      headers: { "User-Agent": "CreditbuddyControl/1.0" },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!response.ok) {
      otpStore.delete(cleanPhone);
      return { success: false, message: "Gateway rejected OTP dispatch." };
    }

    return {
      success: true,
      message: `Verification code sent to +91 ${cleanPhone.slice(0, 2)}******${cleanPhone.slice(-2)}`,
    };
  } catch {
    otpStore.delete(cleanPhone);
    return {
      success: false,
      message: "Failed to reach OTP gateway.",
    };
  }
}

export function verifyMobileOtp(
  phone: string,
  inputOtp: string
): { valid: boolean; message: string } {
  const cleanPhone = normalizePhone(phone);
  const stored = otpStore.get(cleanPhone);

  if (!stored) {
    return { valid: false, message: "No active verification code found." };
  }

  if (Date.now() > stored.expiresAt) {
    otpStore.delete(cleanPhone);
    return { valid: false, message: "Verification code expired. Request a new code." };
  }

  if (stored.attempts >= MAX_VERIFY_ATTEMPTS) {
    otpStore.delete(cleanPhone);
    return { valid: false, message: "Too many invalid attempts. Request a new code." };
  }

  const cleanInput = inputOtp.trim();
  const candidateHash = sha256Hex(`${cleanPhone}:${cleanInput}`);
  if (!timingSafeEqualStr(stored.hash, candidateHash)) {
    stored.attempts += 1;
    otpStore.set(cleanPhone, stored);
    return { valid: false, message: "Incorrect verification code." };
  }

  otpStore.delete(cleanPhone);
  return { valid: true, message: "Mobile number verified." };
}

export function sendEmailOtp(email: string): { success: boolean; message: string } {
  const cleanEmail = email.toLowerCase().trim();
  const existing = emailOtpStore.get(cleanEmail);
  if (existing && Date.now() - existing.sentAt < RESEND_COOLDOWN_MS) {
    return { success: false, message: "Please wait before requesting another code." };
  }

  // Email delivery requires SMTP/provider integration; refuse to fabricate success or leak codes.
  return {
    success: false,
    message: "Email OTP sign-in is disabled until an SMTP provider is configured. Use Google or Email/Password.",
  };
}

export function verifyEmailOtp(
  email: string,
  inputOtp: string
): { valid: boolean; message: string } {
  const cleanEmail = email.toLowerCase().trim();
  const stored = emailOtpStore.get(cleanEmail);

  if (!stored) {
    return { valid: false, message: "No active verification code found." };
  }

  if (Date.now() > stored.expiresAt) {
    emailOtpStore.delete(cleanEmail);
    return { valid: false, message: "Code expired. Request a new code." };
  }

  if (stored.attempts >= MAX_VERIFY_ATTEMPTS) {
    emailOtpStore.delete(cleanEmail);
    return { valid: false, message: "Too many attempts. Request a new code." };
  }

  const candidateHash = sha256Hex(`${cleanEmail}:${inputOtp.trim()}`);
  if (!timingSafeEqualStr(stored.hash, candidateHash)) {
    stored.attempts += 1;
    emailOtpStore.set(cleanEmail, stored);
    return { valid: false, message: "Invalid email verification code." };
  }

  emailOtpStore.delete(cleanEmail);
  return { valid: true, message: "Email code verified." };
}
