import { Catalogue } from "@/components/studio/catalogue";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("studio");

export default function StudioPage() {
  return <Catalogue />;
}
