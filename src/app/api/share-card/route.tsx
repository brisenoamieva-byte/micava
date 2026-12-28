import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { NextResponse } from "next/server";
import { hitShareCardRateLimit } from "@/lib/api-guard";
import {
  parseShareCardBody,
  shareCardSize,
  type ShareCardInput,
} from "@/lib/share-card-request";

export const runtime = "nodejs";
export const maxDuration = 15;

async function literataFont(): Promise<ArrayBuffer | null> {
  try {
    const file = path.join(process.cwd(), "public", "fonts", "Literata-SemiBold.ttf");
    const buf = await readFile(file);
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  } catch {
    return null;
  }
}

function cardCopy(locale: "es" | "en") {
  return locale === "es"
    ? {
        table: "Mesa",
        footer: "Qué decir de este vino",
      }
    : {
        table: "Table",
        footer: "What to say about this wine",
      };
}

function ShareCardImage({ input }: { input: ShareCardInput }) {
  const copy = cardCopy(input.locale);
  const story = input.format === "story";
  const meta = [input.winery, input.vintage].filter(Boolean).join(" · ");
  const rating =
    input.rating == null ? "" : `Cavatale ${input.rating.toFixed(1)}`;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background:
          "linear-gradient(145deg, #f6f2ea 0%, #e8e2d6 48%, #d9cfc0 100%)",
        padding: story ? "72px 72px 80px" : "64px 68px",
        fontFamily: "ui-serif, Georgia, 'Times New Roman', Times, serif",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div
          style={{
            display: "flex",
            color: "#6e1f2c",
            fontSize: 36,
            fontWeight: 600,
            letterSpacing: "-0.02em",
          }}
        >
          Cavatale
        </div>
        <div
          style={{
            display: "flex",
            color: "#3c3731",
            fontSize: 26,
            opacity: 0.85,
          }}
        >
          cavatale.com
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div
          style={{
            display: "flex",
            color: "#141210",
            fontSize: story ? 72 : 64,
            fontWeight: 600,
            lineHeight: 1.05,
            letterSpacing: "-0.03em",
            maxWidth: 940,
          }}
        >
          {input.name}
        </div>
        {meta ? (
          <div
            style={{
              display: "flex",
              color: "#6e1f2c",
              fontSize: 32,
              fontWeight: 500,
            }}
          >
            {meta}
          </div>
        ) : null}
        {input.hook ? (
          <div
            style={{
              display: "flex",
              color: "#141210",
              fontSize: story ? 42 : 38,
              lineHeight: 1.25,
              marginTop: 12,
            }}
          >
            {`“${input.hook}”`}
          </div>
        ) : null}
        {rating ? (
          <div
            style={{
              display: "flex",
              alignSelf: "flex-start",
              marginTop: 8,
              padding: "10px 22px",
              borderRadius: 999,
              background: "rgba(110, 31, 44, 0.1)",
              color: "#6e1f2c",
              fontSize: 28,
              fontWeight: 600,
            }}
          >
            {rating}
          </div>
        ) : null}
        {input.pairing ? (
          <div
            style={{
              display: "flex",
              color: "#141210",
              fontSize: 28,
              marginTop: 4,
            }}
          >
            {`${copy.table}: ${input.pairing}`}
          </div>
        ) : null}
        {input.curiosity ? (
          <div
            style={{
              display: "flex",
              color: "#3c3731",
              fontSize: 26,
              lineHeight: 1.3,
            }}
          >
            {input.curiosity}
          </div>
        ) : null}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderTop: "1px solid rgba(110, 31, 44, 0.22)",
          paddingTop: 28,
        }}
      >
        <div style={{ display: "flex", color: "#3c3731", fontSize: 28 }}>
          Cavatale
        </div>
        <div
          style={{
            display: "flex",
            color: "#6e1f2c",
            fontSize: 24,
            fontWeight: 500,
          }}
        >
          {copy.footer}
        </div>
      </div>
    </div>
  );
}

export async function POST(request: Request) {
  if (hitShareCardRateLimit(request)) {
    return NextResponse.json({ error: "rate" }, { status: 429 });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const input = parseShareCardBody(raw);
  if (!input) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const size = shareCardSize(input.format);
  const font = await literataFont();
  const image = new ImageResponse(<ShareCardImage input={input} />, {
    ...size,
    ...(font
      ? {
          fonts: [
            {
              name: "Literata",
              data: font,
              style: "normal" as const,
              weight: 600 as const,
            },
          ],
        }
      : {}),
  });

  return new NextResponse(image.body, {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "no-store",
    },
  });
}
