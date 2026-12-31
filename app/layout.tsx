import type { Metadata } from "next";
import { IBM_Plex_Mono, Libre_Franklin } from "next/font/google";
import { LanguageProvider } from "@/components/language";
import { getLanguage, getText } from "@/lib/i18n/server";
import "./globals.css";

// Franklin Gothic is the long-standing voice of museum wall labels.
const franklin = Libre_Franklin({
  variable: "--font-franklin",
  subsets: ["latin"],
  style: ["normal", "italic"],
});

// Reserved for hashes and record IDs, where 0/O and 1/l must be told apart.
const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

// The language cookie decides <html lang> and every text, so no page has a shell without it.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: { default: "REMBUK", template: "%s | REMBUK" },
    description: (await getText()).description,
  };
}

const applySavedTheme = `try{if(localStorage.getItem("rembuk-theme")==="dark")document.documentElement.dataset.theme="dark"}catch{}`;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const language = await getLanguage();
  return (
    <html
      lang={language}
      className={`${franklin.variable} ${plexMono.variable} antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: applySavedTheme }} />
      </head>
      <body className="flex min-h-dvh flex-col font-sans">
        <LanguageProvider language={language}>{children}</LanguageProvider>
      </body>
    </html>
  );
}
