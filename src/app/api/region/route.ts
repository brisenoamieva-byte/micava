import { NextResponse, type NextRequest } from "next/server";
import { displayCurrencyForCountry } from "@/lib/money";
import { resolveMarketGeoFromRequest } from "@/lib/market-geo";

export const runtime = "nodejs";

/** Display currency from the place the person is scanning, not the wine's country. */
export async function GET(request: NextRequest) {
  const market = resolveMarketGeoFromRequest(request);
  return NextResponse.json({
    countryCode: market.countryCode,
    currency: displayCurrencyForCountry(market.countryCode),
  });
}
