"use client";

import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Film, MapPin, Ticket } from "lucide-react";
import { RootState } from "@/GlobalState/store";
import { setCityToggle } from "@/GlobalState/slices/citySlice";
import { MovieType } from "@/types/movieType";
import MovieCard from "./MovieCard";
import { MovieGridSkeleton } from "./MovieSkeleton";

function ShowMovieList() {
  const dispatch = useDispatch();
  const { selectedCity } = useSelector((state: RootState) => state.city);
  const [list, setList] = useState<MovieType[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!selectedCity) {
      setList([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const controller = new AbortController();

    async function fetchMovies() {
      try {
        const response = await fetch(
          `/api/movie/movie-with-show?city=${encodeURIComponent(selectedCity ?? "")}`,
          { signal: controller.signal }
        );

        if (!response.ok) {
          throw new Error("Failed to fetch movies");
        }

        const data = await response.json();
        setList(data.data ?? []);
      } catch (error) {
        if ((error as Error).name !== "AbortError") {
          console.error("Error fetching city shows:", error);
          setList([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    fetchMovies();
    return () => controller.abort();
  }, [selectedCity]);

  if (!selectedCity) {
    return null;
  }

  const cityLabel =
    selectedCity.charAt(0).toUpperCase() + selectedCity.slice(1);

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-[#F84464]/10 rounded-lg">
            <Ticket className="h-5 w-5 text-[#F84464]" />
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Book Tickets in{" "}
            <span className="text-[#F84464]">{cityLabel}</span>
          </h2>
        </div>

        <button
          type="button"
          onClick={() => dispatch(setCityToggle())}
          className="text-sm font-medium text-[#F84464] hover:underline inline-flex items-center gap-1"
        >
          <MapPin className="w-3.5 h-3.5" />
          Switch City
        </button>
      </div>

      {loading ? (
        <MovieGridSkeleton count={4} />
      ) : list.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {list.map((movie) => (
            <MovieCard
              key={movie.id}
              data={movie}
              selectedCity={selectedCity}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-12 px-4 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className="bg-slate-100 dark:bg-slate-800 p-3.5 rounded-full mb-3">
            <Film className="h-7 w-7 text-slate-400" />
          </div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
            No live shows in {cityLabel} yet
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mb-4">
            Try switching to another metro city or browse all movies below.
          </p>
          <button
            type="button"
            onClick={() => dispatch(setCityToggle())}
            className="px-4 py-2 rounded-full bg-[#F84464] hover:bg-[#e13454] text-white text-sm font-medium transition-colors"
          >
            Choose Another City
          </button>
        </div>
      )}
    </section>
  );
}

export default ShowMovieList;
