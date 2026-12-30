import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: "Creditbuddy Control — App Operations & Telemetry",
  description: "Remote configuration, festival theming, content studio, complaints, and observability for Creditbuddy Android.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className="dark">
      <body className="font-sans antialiased min-h-screen bg-background text-text-primary selection:bg-brand-lime selection:text-brand-carbon">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
