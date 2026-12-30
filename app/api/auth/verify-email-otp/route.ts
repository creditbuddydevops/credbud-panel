import { NextRequest, NextResponse } from "next/server";
import { verifySameOrigin } from "@/lib/security";

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }
  return NextResponse.json(
    { error: "Email OTP sign-in is disabled until an SMTP provider is configured. Use Google SSO or Email/Password." },
    { status: 501 }
  );
}
