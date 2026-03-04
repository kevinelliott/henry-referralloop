import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ReferralLoop — Automated Referral Programs for Service Businesses",
  description: "Turn happy clients into your best salespeople. Automated referral tracking, reward management, and client-facing referral pages. $15/mo.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-gray-950 text-gray-100 min-h-screen antialiased">{children}</body>
    </html>
  );
}
