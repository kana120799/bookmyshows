"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Calendar, Clock, Heart, MapPin, Ticket } from "lucide-react";
import { cn } from "@/lib/utils";
import Loader from "./Loader";
import { useParams, useRouter } from "next/navigation";
import { useDispatch } from "react-redux";
import { setCityToggle } from "@/GlobalState/slices/citySlice";
import { Button } from "./ui/button";

interface Address {
  id: string;
  street: string;
  city: string;
  state: string;
  zipCode: string;
}

interface Cinema {
  id: string;
  name: string;
  address: Address;
}

interface Hall {
  id: string;
  name: string;
  cinemaId: string;
}

interface Movie {
  language: string;
  title: string;
  genre: string[];
  durationMins: number;
}

interface ShowsType {
  cinemaHallId: string;
  id: string;
  movieId: string;
  startTime: string;
}

interface MovieShowtimesProps {
  setShowId: (id: string) => void;
}

export default function CinemasByCity({ setShowId }: MovieShowtimesProps) {
  const router = useRouter();
  const dispatch = useDispatch();
  const params = useParams<{ city: string; id: string }>();
  const city = decodeURIComponent(params.city || "");
  const id = params.id;

  const [cinemas, setCinemas] = useState<Cinema[]>([]);
  const [halls, setHalls] = useState<Hall[]>([]);
  const [movie, setMovie] = useState<Movie | null>(null);
  const [shows, setShows] = useState<ShowsType[]>([]);
  const [loading, setLoading] = useState(true);
  const [emptyMessage, setEmptyMessage] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<Record<string, boolean>>({});

  const today = useMemo(() => new Date(), []);

  useEffect(() => {
    if (!city || !id) return;
    setLoading(true);
    setEmptyMessage(null);

    async function fetchCinemas() {
      try {
        const response = await fetch(
          `/api/admin/cinema/city/?city=${encodeURIComponent(
            city
          )}&movieId=${encodeURIComponent(id)}&date=${encodeURIComponent(
            today.toISOString()
          )}`,
          { cache: "no-store" }
        );

        if (response.status === 404) {
          setEmptyMessage(`No shows scheduled for this movie in ${city}.`);
          setCinemas([]);
          setShows([]);
          return;
        }

        if (!response.ok) {
          throw new Error(`Failed to fetch data: ${response.status}`);
        }

        const responseData = await response.json();
        setMovie(responseData.data.movie ?? null);
        setCinemas(responseData.data.cinemas ?? []);
        setHalls(responseData.data.halls ?? []);
        setShows(responseData.data.shows ?? []);
      } catch (err) {
        console.error("Error fetching cinemas:", err);
        setEmptyMessage("Unable to load cinemas right now.");
      } finally {
        setLoading(false);
      }
    }

    fetchCinemas();
  }, [city, id, today]);

  const toggleFavorite = (cinemaId: string) => {
    setFavorites((prev) => ({ ...prev, [cinemaId]: !prev[cinemaId] }));
  };

  if (loading) return <Loader />;

  if (emptyMessage || !movie) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-4 px-4 text-center">
        <div className="p-4 rounded-full bg-rose-50 dark:bg-rose-950/40 text-[#F84464]">
          <Ticket className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
          {emptyMessage || "No showtimes found"}
        </h2>
        <div className="flex flex-wrap gap-3">
          <Button
            onClick={() => dispatch(setCityToggle())}
            className="bg-[#F84464] hover:bg-[#e13454] text-white rounded-full px-6"
          >
            <MapPin className="w-4 h-4 mr-1.5" />
            Switch City
          </Button>
          <Button
            variant="outline"
            onClick={() => router.push(`/customer/home/${city.toLowerCase()}`)}
            className="rounded-full px-6"
          >
            Back to Movies
          </Button>
        </div>
      </div>
    );
  }

  const dayLabel = today.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase();
  const dateNum = today.getDate();
  const monthLabel = today.toLocaleDateString("en-US", { month: "short" }).toUpperCase();

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              {movie.title}{" "}
              <span className="text-sm font-medium text-slate-500">
                ({movie.language})
              </span>
            </h1>
            <div className="flex flex-wrap gap-2 mt-2">
              {movie.genre?.map((genre, index) => (
                <span
                  key={index}
                  className="px-2.5 py-0.5 text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-full"
                >
                  {genre}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-col items-center justify-center px-4 py-2 rounded-xl bg-[#F84464] text-white">
            <span className="text-[10px] font-semibold tracking-wider">{dayLabel}</span>
            <span className="text-lg font-bold leading-tight">{dateNum}</span>
            <span className="text-[10px] font-medium">{monthLabel}</span>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {cinemas.map((cinema) => {
          const cinemaHallIds = new Set(
            halls.filter((h) => h.cinemaId === cinema.id).map((h) => h.id)
          );
          const cinemaShows = shows.filter((s) =>
            cinemaHallIds.size > 0 ? cinemaHallIds.has(s.cinemaHallId) : true
          );

          return (
            <div
              key={cinema.id}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => toggleFavorite(cinema.id)}
                    className="mt-0.5 text-slate-400 hover:text-[#F84464] transition-colors"
                  >
                    <Heart
                      className={cn(
                        "h-5 w-5",
                        favorites[cinema.id] && "fill-[#F84464] text-[#F84464]"
                      )}
                    />
                  </button>
                  <div>
                    <h3 className="font-semibold text-slate-900 dark:text-white text-lg">
                      {cinema.name}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                      {cinema.address.street}, {cinema.address.city},{" "}
                      {cinema.address.state} {cinema.address.zipCode}
                    </p>
                  </div>
                </div>

                <div className="hidden sm:flex items-center gap-4 text-xs font-medium">
                  <span className="inline-flex items-center gap-1 text-emerald-600">
                    <Clock className="w-3.5 h-3.5" />
                    M-Ticket
                  </span>
                  <span className="inline-flex items-center gap-1 text-amber-600">
                    <Calendar className="w-3.5 h-3.5" />
                    2hr Cancellation
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                {cinemaShows.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setShowId(item.id)}
                    className="px-4 py-2 rounded-lg border border-emerald-500 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-sm font-semibold transition-colors"
                  >
                    {new Date(item.startTime).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
