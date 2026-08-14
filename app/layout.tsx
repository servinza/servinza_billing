import type { Metadata } from "next";
import { Cormorant_Garamond, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const display = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display",
});
const body = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
});
const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: {
    default: "Servinza Billing",
    template: "%s | Servinza Billing",
  },
  description:
    "Servinza Billing — the entire billing workflow, from MR to invoice, in one place: MR entries, PR/PO tracking, invoices, and pending payments, all automated.",
  applicationName: "Servinza Billing",
  keywords: [
    "Servinza Billing",
    "MR invoice automation",
    "bill management system",
    "PR PO tracking",
    "pending payments",
  ],
  icons: {
    icon: "/duhs-logo.png",
    shortcut: "/duhs-logo.png",
    apple: "/duhs-logo.png",
  },
  openGraph: {
    title: "Servinza Billing",
    description: "From MR to invoice automation — Servinza Billing.",
    siteName: "Servinza Billing",
    images: ["/duhs-logo.png"],
    type: "website",
  },
  // This is an internal finance/billing tool holding real payment data —
  // it should never show up in public search results, so it's kept out of
  // search-engine indexes on purpose rather than optimized to rank.
  robots: {
    index: false,
    follow: false,
  },
};

export const viewport = {
  themeColor: "#13294F",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body
        className={`${display.variable} ${body.variable} ${mono.variable} font-body bg-parchment text-ink antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
