"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import { ArrowLeft, Search, X } from "lucide-react";

interface Movie {
  id: string;
  title: string;
}

interface Hall {
  id: string;
  name: string;
  totalSeats: number;
}

interface ShowData {
  movieId: string;
  cinemaHallId: string;
  startTime: string;
}

export default function CreateShow() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [cinemaId, setCinemaId] = useState("");
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
  const [selectedHall, setSelectedHall] = useState<Hall | null>(null);
  const [startTime, setStartTime] = useState("");
  const [movies, setMovies] = useState<Movie[]>([]);
  const [halls, setHalls] = useState<Hall[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounceTimeout = useRef<NodeJS.Timeout | null>(null);

  const handleMovieSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    const query = e.target.value;
    setSearchQuery(query);

    if (debounceTimeout.current) {
      clearTimeout(debounceTimeout.current);
    }

    if (query.trim().length > 2) {
      debounceTimeout.current = setTimeout(async () => {
        setLoading(true);
        try {
          const response = await axios.get(
            `/api/movie?search=${encodeURIComponent(query)}`
          );
          const filteredData = (response.data.data || []).map(
            ({ id, title }: { id: string; title: string }) => ({ id, title })
          );
          setMovies(filteredData);
        } catch (err) {
          console.error("Error fetching movies:", err);
          setError("Failed to fetch movies.");
        } finally {
          setLoading(false);
        }
      }, 400);
    } else {
      setMovies([]);
    }
  };

  useEffect(() => {
    return () => {
      if (debounceTimeout.current) clearTimeout(debounceTimeout.current);
    };
  }, []);

  const handleFetchHalls = async () => {
    if (!cinemaId.trim()) {
      setError("Please enter a Cinema ID.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await axios.get(
        `/api/admin/hall?cinemaId=${encodeURIComponent(cinemaId)}`
      );
      const filteredData = (response.data || []).map(
        ({ id, name, totalSeats }: Hall) => ({ id, name, totalSeats })
      );
      setHalls(filteredData);
    } catch (err) {
      console.error("Error fetching halls:", err);
      setError("Failed to fetch halls.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMovie || !selectedHall || !startTime) {
      setError("Please select a movie, hall, and start time.");
      return;
    }

    const showData: ShowData = {
      movieId: selectedMovie.id,
      cinemaHallId: selectedHall.id,
      startTime: new Date(startTime).toISOString(),
    };

    setLoading(true);
    setError(null);
    try {
      const response = await axios.post("/api/admin/show", showData);
      if (response.status >= 200 && response.status < 300) {
        router.push("/admin/show");
      }
    } catch (err) {
      console.error("Error creating show:", err);
      setError("Failed to create show.");
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    "mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-sm focus:border-[#F84464] focus:outline-none focus:ring-1 focus:ring-[#F84464]";

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-4 sm:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Schedule New Show
          </h1>
          <p className="text-sm text-slate-500">
            Pair a movie with a cinema hall and start time.
          </p>
        </div>
        <button
          type="button"
          onClick={() => router.push("/admin/show")}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <section>
          <label
            htmlFor="movie-search"
            className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
          >
            Search Movie
          </label>
          <div className="relative mt-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              id="movie-search"
              type="text"
              value={searchQuery}
              onChange={handleMovieSearch}
              placeholder="Type at least 3 characters..."
              className="block w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3.5 py-2 text-sm text-slate-900 shadow-sm focus:border-[#F84464] focus:outline-none focus:ring-1 focus:ring-[#F84464]"
              disabled={loading}
            />
          </div>
          {movies.length > 0 && (
            <div className="mt-2 max-h-44 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100 shadow-sm">
              {movies.map((movie) => (
                <button
                  key={movie.id}
                  type="button"
                  onClick={() => {
                    setSelectedMovie(movie);
                    setMovies([]);
                    setSearchQuery("");
                  }}
                  className="block w-full px-3.5 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                >
                  {movie.title}
                </button>
              ))}
            </div>
          )}
          {selectedMovie && (
            <div className="mt-3 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm">
              <span className="font-medium text-emerald-900">
                {selectedMovie.title}
              </span>
              <button
                type="button"
                onClick={() => setSelectedMovie(null)}
                className="text-emerald-700 hover:text-emerald-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
        </section>

        <section>
          <label
            htmlFor="cinema-id"
            className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
          >
            Cinema ID
          </label>
          <div className="mt-1 flex gap-2.5">
            <input
              id="cinema-id"
              type="text"
              value={cinemaId}
              onChange={(e) => setCinemaId(e.target.value)}
              placeholder="Paste Cinema UUID from Cinemas table"
              className="flex-1 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-sm focus:border-[#F84464] focus:outline-none focus:ring-1 focus:ring-[#F84464]"
              disabled={loading}
            />
            <button
              type="button"
              onClick={handleFetchHalls}
              disabled={loading}
              className="rounded-lg border border-slate-200 bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              Fetch Halls
            </button>
          </div>
          {halls.length > 0 && !selectedHall && (
            <div className="mt-2 max-h-44 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
              {halls.map((hall) => (
                <button
                  key={hall.id}
                  type="button"
                  onClick={() => setSelectedHall(hall)}
                  className="block w-full px-3.5 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                >
                  {hall.name} ({hall.totalSeats} seats)
                </button>
              ))}
            </div>
          )}
          {selectedHall && (
            <div className="mt-3 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm">
              <span className="font-medium text-emerald-900">
                {selectedHall.name} ({selectedHall.totalSeats} seats)
              </span>
              <button
                type="button"
                onClick={() => setSelectedHall(null)}
                className="text-emerald-700 hover:text-emerald-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
        </section>

        <section>
          <label
            htmlFor="start-time"
            className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
          >
            Show Start Time
          </label>
          <input
            id="start-time"
            type="datetime-local"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className={inputClass}
            disabled={loading}
          />
        </section>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="flex items-center gap-3 border-t border-slate-100 pt-4">
          <button
            type="submit"
            disabled={loading}
            className="flex-1 rounded-lg bg-[#F84464] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#e13756] disabled:opacity-50 transition-colors"
          >
            {loading ? "Creating..." : "Create Show"}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => router.push("/admin/show")}
            className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
