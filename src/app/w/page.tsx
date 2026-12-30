import type { Metadata } from "next";
import { WineIndexView } from "@/components/WinePages";

const title = "Stories behind the label — Cavatale";
const description =
  "Why a wine has that name, that number or that bicycle on its label. Short stories with their sources.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/w" },
  openGraph: {
    type: "website",
    siteName: "Cavatale",
    url: "/w",
    title,
    description,
    images: ["/og.jpg"],
  },
};

export default function WineIndexPage() {
  return <WineIndexView />;
}
