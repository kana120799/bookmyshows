import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import GlobalCityWrapper from "@/components/GlobalCityWrapper";
import ChatButton from "@/components/ChatBot/ChatButton";

export const metadata: Metadata = {
  title: "BookMyShow — Explore Movies & Cinemas",
  description: "Browse movies, cinema showtimes, and book tickets online.",
};

export default function CustomerLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <Navbar />
      <GlobalCityWrapper />
      <main className="flex-1">{children}</main>
      <ChatButton />
    </div>
  );
}
