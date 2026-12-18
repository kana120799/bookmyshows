"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Building2,
  Calendar,
  Clapperboard,
  Film,
  LayoutDashboard,
  LogOut,
  Ticket,
  Users,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { handleSignOut } from "@/action/SignOut";

const navItems = [
  { title: "Dashboard", url: "/admin", icon: LayoutDashboard },
  { title: "Movies", url: "/admin/movie", icon: Film },
  { title: "Cinemas", url: "/admin/cinema", icon: Building2 },
  { title: "Shows", url: "/admin/show", icon: Calendar },
  { title: "Bookings", url: "/admin/booking", icon: Ticket },
  { title: "Users", url: "/admin/users", icon: Users },
];

export function AppSidebar() {
  const pathname = usePathname();
  const [signingOut, setSigningOut] = useState(false);

  const isRouteActive = (url: string) => {
    if (url === "/admin") return pathname === "/admin";
    return pathname?.startsWith(url);
  };

  const onSignOut = async () => {
    try {
      setSigningOut(true);
      await handleSignOut();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <Sidebar className="border-r border-slate-800 bg-slate-950 text-slate-100">
      <SidebarHeader className="border-b border-slate-800 px-5 py-4 bg-slate-950">
        <Link href="/admin" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F84464] text-white">
            <Clapperboard className="h-4 w-4" />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-bold tracking-tight text-white">
              BookMyShow
            </span>
            <span className="text-[11px] font-medium text-slate-400">
              Admin Workspace
            </span>
          </div>
        </Link>
      </SidebarHeader>

      <SidebarContent className="bg-slate-950 px-3 py-4">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu className="space-y-1">
              {navItems.map((item) => {
                const active = isRouteActive(item.url);
                const Icon = item.icon;
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton asChild isActive={active}>
                      <Link
                        href={item.url}
                        className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                          active
                            ? "bg-[#F84464] text-white hover:bg-[#F84464] hover:text-white"
                            : "text-slate-300 hover:bg-slate-900 hover:text-white"
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-slate-800 bg-slate-950 p-3">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={onSignOut}
              disabled={signingOut}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-900 hover:text-rose-400 transition-colors"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span>{signingOut ? "Signing out..." : "Sign Out"}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
