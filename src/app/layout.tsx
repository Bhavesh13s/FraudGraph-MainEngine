import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "FraudGraph — Signal Room · mule-ring detection you can audit",
  description: "Label-free, explainable, self-red-teaming detection of money-mule rings in UPI-style payment streams.",
  icons: {
    icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%23050608'/%3E%3Ccircle cx='6' cy='9' r='2.5' fill='%234ff0c2'/%3E%3Ccircle cx='6' cy='23' r='2.5' fill='%234ff0c2'/%3E%3Ccircle cx='16' cy='16' r='4.4' fill='%23ff4d2e'/%3E%3Ccircle cx='26' cy='9' r='2.5' fill='%23ff8a5e'/%3E%3Ccircle cx='26' cy='23' r='2.5' fill='%23ff8a5e'/%3E%3C/svg%3E",
  },
};

export const viewport: Viewport = { themeColor: "#050608", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
