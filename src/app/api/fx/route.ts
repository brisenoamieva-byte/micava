import { NextResponse } from "next/server";
import { FALLBACK_USD_MXN } from "@/lib/money";

export const runtime = "nodejs";

/** Pesos per US dollar, cached for half a day. */
export async function GET() {
  try {
    const res = await fetch(
      "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json",
      { next: { revalidate: 60 * 60 * 12 } }
    );
    if (res.ok) {
      const data = (await res.json()) as { usd?: { mxn?: number } };
      const mxn = data.usd?.mxn;
      if (typeof mxn === "number" && mxn > 8 && mxn < 40) {
        return NextResponse.json({ usdMxn: mxn });
      }
    }
  } catch {
    /* use the fallback rate */
  }
  return NextResponse.json({ usdMxn: FALLBACK_USD_MXN });
}
