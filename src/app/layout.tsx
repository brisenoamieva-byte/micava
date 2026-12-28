import type { Metadata, Viewport } from "next";
import { Literata, Nunito } from "next/font/google";
import { AuthProvider } from "@/lib/auth-store";
import { CellarProvider } from "@/lib/cellar-store";
import { LocaleProvider } from "@/lib/i18n";
import { MoneyProvider } from "@/lib/money-provider";
import { PasswordRecoveryRedirect } from "@/components/PasswordRecoveryRedirect";
import { PwaRegister } from "@/components/PwaRegister";
import { TelemetryBoot } from "@/components/TelemetryBoot";
import "./globals.css";

const outfit = Nunito({
  variable: "--font-outfit",
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
  display: "swap",
});

const cormorant = Literata({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://cavatale.com"),
  title: "Cavatale — Scan the label. Ask for the story.",
  description:
    "Scan the label, ask for the story, and build the map of your cellar. Free.",
  applicationName: "Cavatale",
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "Cavatale",
    title: "Cavatale — Scan the label. Ask for the story.",
    description:
      "Scan the label, ask for the story, and build the map of your cellar. Free.",
    url: "https://cavatale.com",
    images: [
      {
        url: "/og.jpg",
        width: 1200,
        height: 630,
        alt: "Cavatale",
        type: "image/jpeg",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Cavatale — Scan the label. Ask for the story.",
    description:
      "Scan the label, ask for the story, and build the map of your cellar. Free.",
    images: ["/og.jpg"],
  },
  appleWebApp: {
    capable: true,
    title: "Cavatale",
    statusBarStyle: "default",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32", type: "image/x-icon" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16.png", sizes: "16x16", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#f4efe6",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${outfit.variable} ${cormorant.variable} h-full`}
    >
      <head>
        <link
          rel="preload"
          href="/brand/cavatale-mark.png"
          as="image"
          type="image/png"
        />
      </head>
      <body className="min-h-full antialiased">
        <LocaleProvider>
          <MoneyProvider>
          <AuthProvider>
            <CellarProvider>
              <PasswordRecoveryRedirect />
              {children}
              <PwaRegister />
              <TelemetryBoot />
            </CellarProvider>
          </AuthProvider>
          </MoneyProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
