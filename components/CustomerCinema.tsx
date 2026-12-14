"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { MapPin, Sparkles } from "lucide-react";
import { RootState } from "@/GlobalState/store";
import { setCityToggle, setSelectedCity } from "@/GlobalState/slices/citySlice";
import ShowMovieList from "./ShowMovieList";
import MovieList from "./MovieList";

const QUICK_CITIES = ["Mumbai", "Delhi", "Bangalore", "Hyderabad", "Pune"];

export default function CustomerCinema() {
  const params = useParams<{ city?: string }>();
  const router = useRouter();
  const dispatch = useDispatch();
  const { selectedCity } = useSelector((state: RootState) => state.city);

  useEffect(() => {
    if (!params?.city) return;
    const urlCity = decodeURIComponent(params.city).trim().toLowerCase();
    if (!urlCity || urlCity === "null") return;

    if (selectedCity?.toLowerCase() !== urlCity) {
      dispatch(setSelectedCity(urlCity));
    }
    if (typeof window !== "undefined") {
      localStorage.setItem("city", urlCity);
    }
  }, [params?.city, selectedCity, dispatch]);

  const handleQuickCity = (city: string) => {
    const slug = city.toLowerCase();
    dispatch(setSelectedCity(slug));
    localStorage.setItem("city", slug);
    router.push(`/customer/home/${encodeURIComponent(slug)}`);
  };

  const formattedCity = selectedCity
    ? selectedCity.charAt(0).toUpperCase() + selectedCity.slice(1)
    : null;

  return (
    <div className="space-y-10 pb-16">
      {/* Hero Banner */}
      <section className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-[#311022] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <div className="max-w-3xl space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-medium text-pink-200">
              <Sparkles className="w-3.5 h-3.5 text-[#F84464]" />
              <span>AI-Powered Discovery &amp; Smart Seat Advisor</span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
              {formattedCity
                ? `Movies & Showtimes in ${formattedCity}`
                : "Book Movie Tickets Across India"}
            </h1>

            <p className="text-slate-300 text-sm sm:text-base max-w-2xl">
              {formattedCity
                ? "Pick a cinema near you, get AI seat recommendations, and lock seats in real time."
                : "Select your city to see live cinema showtimes, or explore the full movie catalog below."}
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => dispatch(setCityToggle())}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#F84464] hover:bg-[#e13454] text-sm font-medium transition-colors"
              >
                <MapPin className="w-4 h-4" />
                <span>{formattedCity ? "Change City" : "Select City"}</span>
              </button>

              {!formattedCity &&
                QUICK_CITIES.map((city) => (
                  <button
                    key={city}
                    type="button"
                    onClick={() => handleQuickCity(city)}
                    className="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs sm:text-sm font-medium transition-colors"
                  >
                    {city}
                  </button>
                ))}
            </div>
          </div>
        </div>
      </section>

      <ShowMovieList />
      <MovieList />
    </div>
  );
}
