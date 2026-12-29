import type { Metadata } from "next";
import { IBM_Plex_Mono, Libre_Franklin } from "next/font/google";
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

export const metadata: Metadata = {
  title: { default: "REMBUK", template: "%s | REMBUK" },
  description:
    "A studio where four AI specialists discuss your artwork with you, and you decide what to keep.",
};

const applySavedTheme = `try{if(localStorage.getItem("rembuk-theme")==="dark")document.documentElement.dataset.theme="dark"}catch{}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${franklin.variable} ${plexMono.variable} antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: applySavedTheme }} />
      </head>
      <body className="flex min-h-dvh flex-col font-sans">{children}</body>
    </html>
  );
}
