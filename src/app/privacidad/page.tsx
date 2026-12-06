import type { Metadata } from "next";
import { PrivacyArticle } from "@/components/legal/LegalArticles";

export const metadata: Metadata = {
  title: "Privacy policy — Cavatale",
  description: "How Cavatale collects, uses, and protects your personal data.",
};

export default function PrivacidadPage() {
  return <PrivacyArticle />;
}
