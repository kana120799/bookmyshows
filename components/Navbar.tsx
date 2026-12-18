"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Film, MapPin, Search, Ticket, User } from "lucide-react";
import { Button } from "./ui/button";
import { RootState } from "@/GlobalState/store";
import { useDispatch, useSelector } from "react-redux";
import { setCityToggle } from "@/GlobalState/slices/citySlice";
import Login from "./Panel/Login";
import Register from "./Panel/Register";
import { handleSignOut } from "@/action/SignOut";
import { Input } from "./ui/input";
import { setMovieSearch } from "@/GlobalState/slices/searchMovieSlice";
import { useDebounce } from "@/hooks/useDebounce";
import { useSession } from "next-auth/react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePathname } from "next/navigation";

export default function Navbar() {
  const dispatch = useDispatch();
  const pathname = usePathname();
  const showSearch =
    pathname === "/" || /^\/customer\/home\/[^/]+$/.test(pathname);
  const { data: session, status } = useSession();
  const { selectedCity } = useSelector((state: RootState) => state.city);
  const reduxSearch = useSelector((state: RootState) => state.search);

  const [toggleCredential, setToggleCredential] = useState(true);
  const [isLoginVisible, setIsLoginVisible] = useState(false);
  const [movieSearch, setMovieSearchLocal] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const loginRef = useRef<HTMLDivElement>(null);
  const prevReduxSearchRef = useRef(reduxSearch);
  const debouncedSearch = useDebounce(movieSearch, 400);

  const cityLabel = selectedCity
    ? selectedCity.charAt(0).toUpperCase() + selectedCity.slice(1)
    : "Select City";

  const homeHref = selectedCity
    ? `/customer/home/${selectedCity.toLowerCase()}`
    : "/";

  useEffect(() => {
    dispatch(setMovieSearch(debouncedSearch));
  }, [debouncedSearch, dispatch]);

  useEffect(() => {
    if (prevReduxSearchRef.current !== "" && reduxSearch === "") {
      setMovieSearchLocal("");
    }
    prevReduxSearchRef.current = reduxSearch;
  }, [reduxSearch]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        loginRef.current &&
        !loginRef.current.contains(event.target as Node)
      ) {
        setIsLoginVisible(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <>
      {isLoginVisible && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div ref={loginRef} className="w-full max-w-md">
            {toggleCredential ? (
              <Login
                toggleCredential={toggleCredential}
                setToggleCredential={setToggleCredential}
                setIsLoginVisible={setIsLoginVisible}
                setIsLoading={setIsLoading}
                isLoading={isLoading}
              />
            ) : (
              <Register
                toggleCredential={toggleCredential}
                setToggleCredential={setToggleCredential}
                setIsLoading={setIsLoading}
                isLoading={isLoading}
              />
            )}
          </div>
        </div>
      )}

      <nav className="sticky top-0 z-50 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 flex-1 min-w-0">
            <Link
              href={homeHref}
              className="flex items-center gap-2.5 shrink-0 group"
            >
              <div className="w-9 h-9 rounded-xl bg-[#F84464] text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                <Film className="w-5 h-5" />
              </div>
              <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                Book<span className="text-[#F84464]">My</span>Show
              </span>
            </Link>

            {showSearch && (
              <form
                onSubmit={(e) => e.preventDefault()}
                className="hidden md:flex items-center flex-1 max-w-md"
              >
                <div className="relative w-full">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <Input
                    type="text"
                    placeholder="Search movies by title, actor, or genre..."
                    value={movieSearch}
                    onChange={(e) => setMovieSearchLocal(e.target.value)}
                    className="pl-10 h-10 w-full rounded-full bg-slate-100/80 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-sm focus-visible:ring-[#F84464]"
                  />
                </div>
              </form>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => dispatch(setCityToggle())}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200/70 dark:border-slate-800 transition-colors"
            >
              <MapPin className="w-4 h-4 text-[#F84464]" />
              <span>{cityLabel}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {!session?.user?.role && status !== "authenticated" ? (
              <Button
                size="sm"
                className="bg-[#F84464] hover:bg-[#e13454] text-white rounded-full px-5 font-medium"
                onClick={() => setIsLoginVisible(true)}
              >
                Sign in
              </Button>
            ) : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="flex items-center gap-2 p-1 pr-2.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={session.user?.image || ""} />
                      <AvatarFallback className="bg-[#F84464]/10 text-[#F84464] text-xs font-semibold">
                        {session.user?.name?.charAt(0).toUpperCase() || "U"}
                      </AvatarFallback>
                    </Avatar>
                    <span className="hidden sm:inline text-sm font-medium text-slate-800 dark:text-slate-100">
                      {session.user?.name}
                    </span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem asChild>
                    <Link
                      href="/customer/profile"
                      className="cursor-pointer flex items-center gap-2"
                    >
                      <User className="w-4 h-4" />
                      <span>Profile</span>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link
                      href="/customer/mybookings"
                      className="cursor-pointer flex items-center gap-2"
                    >
                      <Ticket className="w-4 h-4" />
                      <span>My Bookings</span>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={handleSignOut}
                    className="cursor-pointer text-rose-600 focus:text-rose-600"
                  >
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>

        {showSearch && (
          <div className="md:hidden px-4 pb-3">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                type="text"
                placeholder="Search movies..."
                value={movieSearch}
                onChange={(e) => setMovieSearchLocal(e.target.value)}
                className="pl-10 h-9 w-full rounded-full bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-sm"
              />
            </div>
          </div>
        )}
      </nav>
    </>
  );
}
