import { generateSecret, generateURI, verifySync } from "otplib";
import QRCode from "qrcode";

export interface TotpSetupResult {
  secret: string;
  otpauthUrl: string;
  qrCodeDataUrl: string;
}

/**
 * Generate standard RFC 6238 TOTP credentials compatible with
 * Google Authenticator, Microsoft Authenticator, Authy, 1Password, Duo, etc.
 */
export async function generateTotpSetup(userEmail: string): Promise<TotpSetupResult> {
  const secret = generateSecret();
  const issuer = "Creditbuddy Control";

  const otpauthUrl = generateURI({
    secret,
    label: userEmail,
    issuer,
  });

  const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl, {
    margin: 2,
    width: 240,
    color: {
      dark: "#181818",
      light: "#FFFFFF",
    },
  });

  return {
    secret,
    otpauthUrl,
    qrCodeDataUrl,
  };
}

/**
 * Strictly verify a 6-digit RFC 6238 TOTP token against the server-stored base32 secret.
 */
export function verifyTotpToken(token: string, secret: string): boolean {
  const cleanToken = token.trim();
  const cleanSecret = secret.trim();

  if (!/^\d{6}$/.test(cleanToken) || cleanSecret.length < 16) {
    return false;
  }

  try {
    const result = verifySync({
      token: cleanToken,
      secret: cleanSecret,
      epochTolerance: 30,
    });
    return Boolean(result && result.valid);
  } catch {
    return false;
  }
}
