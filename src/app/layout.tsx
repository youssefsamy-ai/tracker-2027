import "@fontsource-variable/figtree";
import type { Metadata, Viewport } from "next";
import { Shell } from "@/components/shell";
import "./globals.css";

const base = process.env.NEXT_PUBLIC_BASE_PATH || "";

export const metadata: Metadata = {
  title: { default: "2027 | My Year of Growth", template: "%s | 2027 | My Year of Growth" },
  description: "A private vision board and life planner that stays on this device.",
  manifest: `${base}/manifest.webmanifest`,
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5edf3" },
    { media: "(prefers-color-scheme: dark)", color: "#1b1023" },
  ],
};

// The browser itself blocks requests to any other site.
const csp = [
  "default-src 'self'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:", "connect-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'",
].join("; ");

// Runs before first paint so a dark theme never flashes light.
const themeScript = `(()=>{let t;try{t=localStorage.getItem("tracker-2027-theme")}catch{}document.documentElement.dataset.theme=t==="light"||(t==="system"&&!matchMedia("(prefers-color-scheme: dark)").matches)?"light":"dark"})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {process.env.NODE_ENV === "production" && <meta httpEquiv="Content-Security-Policy" content={csp} />}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
