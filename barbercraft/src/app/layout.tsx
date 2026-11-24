import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Figtree } from "next/font/google";
import { cn } from "@/lib/utils";
import { PwaRegistrar } from "@/components/shared/PwaRegistrar";
import { PwaInstallBanner } from "@/components/shared/PwaInstallBanner";

const figtree = Figtree({subsets:['latin'],variable:'--font-sans'});

export const viewport: Viewport = {
  themeColor: "#FFF9F0",
};

export const metadata: Metadata = {
  title: "BarberCraft - Solusi Outsourcing Capster & Tenaga Kerja Barbershop",
  description:
    "Penyedia tenaga capster terlatih dan tersertifikasi siap ditempatkan di barbershop Anda. Fleksibel, profesional, dan bebas drama rekrutmen.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "BarberCraft",
  },
  icons: {
    apple: "/icons/apple-touch-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={cn("scroll-smooth", "font-sans", figtree.variable)}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen flex flex-col justify-between selection:bg-[#F26B21] selection:text-white overflow-x-hidden">
        <PwaRegistrar />
        {children}
        <PwaInstallBanner />
      </body>
    </html>
  );
}
