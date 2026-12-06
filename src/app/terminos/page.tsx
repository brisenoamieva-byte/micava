import type { Metadata } from "next";
import { TermsArticle } from "@/components/legal/LegalArticles";

export const metadata: Metadata = {
  title: "Terms of service — Cavatale",
  description: "Terms of use for the Cavatale app.",
};

export default function TerminosPage() {
  return <TermsArticle />;
}
