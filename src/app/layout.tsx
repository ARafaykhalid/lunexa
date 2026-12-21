import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { ThemeApplier } from "@/components/shared/themeApplier";
import { ThemeScript } from "@/components/shared/themeScript";
import { Toaster, TooltipProvider } from "@/components/ui";
import { site } from "@/config/site";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: site.name, template: `%s · ${site.name}` },
  description: site.description,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={GeistSans.variable} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className={`${GeistMono.variable} antialiased`}>
        <Toaster>
          <TooltipProvider>{children}</TooltipProvider>
        </Toaster>
        <ThemeApplier />
      </body>
    </html>
  );
}
