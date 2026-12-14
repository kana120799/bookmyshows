"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useDispatch, useSelector } from "react-redux";
import { RootState } from "@/GlobalState/store";
import { setSelectedCity } from "@/GlobalState/slices/citySlice";
import Navbar from "./Navbar";
import GlobalCityWrapper from "./GlobalCityWrapper";
import CustomerCinema from "./CustomerCinema";
import ChatButton from "./ChatBot/ChatButton";

export default function Home() {
  const router = useRouter();
  const dispatch = useDispatch();
  const { data: session, status } = useSession();
  const { selectedCity } = useSelector((state: RootState) => state.city);

  useEffect(() => {
    if (status === "loading") return;

    if (session?.user?.role === "ADMIN") {
      router.replace("/admin/cinema");
      return;
    }

    if (!selectedCity && typeof window !== "undefined") {
      const savedCity = localStorage.getItem("city");
      if (savedCity && savedCity !== "null") {
        dispatch(setSelectedCity(savedCity.toLowerCase()));
      }
    }
  }, [status, session, selectedCity, dispatch, router]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <Navbar />
      <GlobalCityWrapper />
      <main className="flex-1">
        <CustomerCinema />
      </main>
      <ChatButton />
    </div>
  );
}
