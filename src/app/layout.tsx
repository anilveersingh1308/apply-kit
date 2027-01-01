import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import Link from "next/link";
import { Finder } from "@/components/tools/finder";
import { site } from "@/lib/site";
import "./globals.css";

const ui = Instrument_Sans({ variable: "--font-ui", subsets: ["latin", "latin-ext"] });
const head = Bricolage_Grotesque({ variable: "--font-head", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `${site.name}: job applications, form photos and PDF tools`, template: `%s | ${site.name}` },
  description: site.description,
  keywords: [
    "photo resize for form",
    "signature resize 10 to 20 kb",
    "compress pdf to 200 kb",
    "passport size photo",
    "resume for a job post",
    "job application email",
    "self attested pdf",
    "e-aadhaar password remove",
    "form ke liye photo size",
    "photo kb kam kaise kare",
    "resume kaise banaye",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: site.name,
    title: site.tagline,
    description: site.description,
    url: "/",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: site.tagline }],
  },
  twitter: { card: "summary_large_image", images: ["/og.png"] },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  manifest: "/manifest.webmanifest",
};
export const viewport: Viewport = { themeColor: "#14213a", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${ui.variable} ${head.variable} antialiased`} suppressHydrationWarning>
      <body className="flex min-h-dvh flex-col" suppressHydrationWarning>
        <a
          href="#main"
          className="sr-only z-50 rounded-xl bg-ink p-3 font-semibold text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to content
        </a>
        <header className="sticky top-0 z-30 border-b border-line bg-surface print:hidden">
          <div className="mx-auto flex h-16 max-w-[86rem] items-center justify-between gap-4 px-4 sm:px-6">
            <Link href="/" className="flex min-h-11 items-center gap-2.5 font-display text-xl font-bold">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/favicon.svg" width={32} height={32} alt="" />
              <span className="max-[26rem]:sr-only">{site.name}</span>
            </Link>
            <nav aria-label="Main" className="flex items-center text-[0.9375rem] font-semibold">
              {[
                ["/apply", "Jobs"],
                ["/forms", "Forms"],
                ["/tools", "Files"],
              ].map(([href, name]) => (
                <Link
                  key={href}
                  href={href}
                  className="inline-flex min-h-11 items-center px-2.5 hover:text-accent-dark sm:px-3.5"
                >
                  {name}
                </Link>
              ))}
              <span className="ml-1 sm:ml-3">
                <Finder />
              </span>
            </nav>
          </div>
        </header>
        <main id="main" className="flex-1">
          {children}
        </main>
        <footer className="border-t border-line bg-surface print:hidden">
          <div className="mx-auto flex max-w-[86rem] flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-4 text-sm text-muted sm:px-6">
            <p>
              {site.name}. {site.tagline}
            </p>
            <nav aria-label="Legal" className="flex gap-5 font-semibold text-ink">
              <Link href="/privacy" className="inline-flex min-h-11 items-center hover:underline">
                Privacy
              </Link>
              <Link href="/terms" className="inline-flex min-h-11 items-center hover:underline">
                Terms
              </Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
