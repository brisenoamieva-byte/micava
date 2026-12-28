import type { Metadata } from "next";
import { TryExperience } from "@/components/try/TryExperience";

export const metadata: Metadata = {
  title: "Prueba Cavatale sin cuenta — escanea una etiqueta y mira qué contar",
  description:
    "Escanea una etiqueta, lee la historia y mira una cava de ejemplo. Sin cuenta. Una botella gratis al día.",
  alternates: { canonical: "/try" },
};

export default function TryPage() {
  return <TryExperience />;
}
