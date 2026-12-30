import type { Metadata } from "next";
import { Catalogue } from "@/components/studio/catalogue";

export const metadata: Metadata = { title: "Your artworks" };

export default function StudioPage() {
  return <Catalogue />;
}
