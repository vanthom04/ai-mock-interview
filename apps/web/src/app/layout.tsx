import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { StoreHydrator } from "@/features/app-shell/components/store-hydrator";
import "./globals.css";

const inter = localFont({
  src: "../assets/fonts/Inter.ttf",
  display: "swap",
  variable: "--font-inter",
  weight: "100 900",
  preload: true,
});

export const metadata: Metadata = {
  title: "InterviewLab — Luyện phỏng vấn với AI",
  description: "Luyện phỏng vấn theo vị trí, kinh nghiệm và mục tiêu nghề nghiệp của bạn.",
  applicationName: "InterviewLab",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#faf8ff",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="vi" data-scroll-behavior="smooth">
      <body className={inter.variable}>
        <StoreHydrator />
        {children}
      </body>
    </html>
  );
}
