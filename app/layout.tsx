import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import ClientWrapper from "@/components/ClientWrapper";
import { SessionProvider } from "next-auth/react";
// import { ToastContainer } from "react-toastify";

import { auth } from "@/auth";
import ToastProvider from "@/components/ToastProvider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "BookMyShow — Movies, Showtimes & Smart Booking",
  description:
    "Discover movies, browse live cinema showtimes, get AI-powered seat recommendations, and book tickets securely.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth();

  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 min-h-screen`}
      >
        <SessionProvider session={session}>
          <ClientWrapper>{children}</ClientWrapper>
        </SessionProvider>
        <ToastProvider />
      </body>
    </html>
  );
}
