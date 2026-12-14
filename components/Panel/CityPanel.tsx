"use client";

import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useRouter } from "next/navigation";
import { MapPin, Search, X } from "lucide-react";
import { indianCities } from "@/const/cities";
import { setCityToggle, setSelectedCity } from "@/GlobalState/slices/citySlice";
import { RootState } from "@/GlobalState/store";

const POPULAR_CITIES = [
  "Mumbai",
  "Delhi",
  "Bangalore",
  "Hyderabad",
  "Pune",
  "Chennai",
  "Kolkata",
  "Ahmedabad",
];

export default function CityPanel() {
  const dispatch = useDispatch();
  const router = useRouter();
  const { selectedCity } = useSelector((state: RootState) => state.city);
  const [showAllCities, setShowAllCities] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  function selectCity(cityName: string) {
    const slug = cityName.toLowerCase();
    dispatch(setSelectedCity(slug));
    localStorage.setItem("city", slug);
    dispatch(setCityToggle());
    router.push(`/customer/home/${encodeURIComponent(slug)}`);
  }

  function clearCityFilter() {
    dispatch(setSelectedCity(null));
    localStorage.removeItem("city");
    dispatch(setCityToggle());
    router.push("/");
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredCities = indianCities.filter((item) => {
    if (!normalizedQuery) {
      return showAllCities ? true : POPULAR_CITIES.includes(item.city);
    }
    return (
      item.city.toLowerCase().includes(normalizedQuery) ||
      item.state.toLowerCase().includes(normalizedQuery)
    );
  });

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Choose your city
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              See movies playing in cinemas near you
            </p>
          </div>
          <button
            type="button"
            onClick={() => dispatch(setCityToggle())}
            aria-label="Close city picker"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search for your city or state..."
              autoFocus
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F84464]"
            />
          </div>

          <div className="max-h-72 overflow-y-auto pr-1">
            {filteredCities.length === 0 ? (
              <p className="text-sm text-center text-slate-500 py-8">
                No matching cities found.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {filteredCities.map((item) => {
                  const isActive =
                    selectedCity?.toLowerCase() === item.city.toLowerCase();
                  return (
                    <button
                      key={item.city}
                      type="button"
                      onClick={() => selectCity(item.city)}
                      className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-left text-sm font-medium transition-all ${
                        isActive
                          ? "border-[#F84464] bg-[#F84464]/10 text-[#F84464]"
                          : "border-slate-200 dark:border-slate-800 hover:border-[#F84464]/60 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                      }`}
                    >
                      <MapPin className="w-3.5 h-3.5 shrink-0 text-[#F84464]" />
                      <span className="truncate">{item.city}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={clearCityFilter}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline underline-offset-4"
            >
              Browse all movies without city filter
            </button>

            {!normalizedQuery && (
              <button
                type="button"
                onClick={() => setShowAllCities((prev) => !prev)}
                className="text-sm font-medium text-[#F84464] hover:underline"
              >
                {showAllCities ? "Show Popular Cities" : "View All Cities"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
