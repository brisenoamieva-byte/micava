import { NextResponse } from "next/server";
import { googleOAuthConfigured } from "@/lib/auth/google-direct";

/** Whether this server can send Google straight to cavatale.com. */
export async function GET() {
  return NextResponse.json({ direct: googleOAuthConfigured() });
}
