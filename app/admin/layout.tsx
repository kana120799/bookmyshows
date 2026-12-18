import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/admin/AppSidbar";
import "../globals.css";

export const metadata: Metadata = {
  title: "Admin Console | BookMyShow",
  description: "Manage cinemas, shows, bookings, users, and AI operations.",
};

export default function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full bg-slate-50 text-slate-900">
        <AppSidebar />
        <main className="flex-1 min-w-0 flex flex-col">
          <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white/95 px-4 sm:px-6 backdrop-blur">
            <div className="flex items-center gap-3">
              <SidebarTrigger className="text-slate-600 hover:text-slate-900" />
              <div className="h-4 w-px bg-slate-200" />
              <span className="text-sm font-semibold tracking-tight text-slate-800">
                Admin Console
              </span>
            </div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
            >
              <span>Storefront</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </header>
          <div className="flex-1">{children}</div>
        </main>
      </div>
    </SidebarProvider>
  );
}
