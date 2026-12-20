import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { AuthGate } from "@/components/auth-gate";
import { DirectionProvider } from "@/components/ui/direction";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "@/styles/globals.css";
import { themeInitScript } from "@/lib/theme";
export const metadata: Metadata = {
  description: "مدیریت فروشگاه، ساده و آفلاین",
  icons: {
    apple: "/brand/logo.png",
    icon: "/brand/logo.png",
  },
  title: "مدیر — Mudir",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html className="font-sans" dir="rtl" lang="fa-AF" suppressHydrationWarning>
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: static theme bootstrap, no user input */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="antialiased">
        <DirectionProvider dir="rtl">
          <TooltipProvider>
            <AuthGate>
              <AppShell>{children}</AppShell>
              <Toaster />
            </AuthGate>
          </TooltipProvider>
        </DirectionProvider>
      </body>
    </html>
  );
}
