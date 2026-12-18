"use client";

import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import Image from "next/image";
import { Clock, Film, Star } from "lucide-react";
import Loader from "@/components/Loader";
import { MovieType } from "@/types/movieType";

export default function MovieAdminList() {
  const [list, setList] = useState<MovieType[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const moviesPerPage = 8;

  const fetchMovies = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await axios.get("/api/movie", {
        params: { page, limit: moviesPerPage },
      });
      const { data, hasMore: more } = response.data;
      setList((prev) => (page === 1 ? data : [...prev, ...data]));
      setHasMore(Boolean(more));
    } catch (err) {
      console.error("Failed to fetch movies:", err);
      setError("Failed to fetch movies. Please try again later.");
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    fetchMovies();
  }, [fetchMovies]);

  if (loading && list.length === 0) {
    return <Loader />;
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {list.length === 0 && !loading ? (
        <div className="rounded-xl border border-slate-200 bg-white py-14 text-center shadow-sm">
          <Film className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">
            No movies found
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Seed or ingest movies into the catalog to view them here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {list.map((movie) => (
            <div
              key={movie.id}
              className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md flex flex-col"
            >
              <div className="relative aspect-[2/3] w-full bg-slate-100 overflow-hidden">
                <Image
                  src={movie.Poster || "/fallback-poster.png"}
                  alt={`${movie.title} poster`}
                  fill
                  sizes="(max-width: 768px) 100vw, 25vw"
                  className="object-cover transition-transform duration-300 group-hover:scale-105"
                />
                {typeof movie.rating === "number" && (
                  <div className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-md bg-slate-950/80 px-2 py-1 text-xs font-semibold text-white backdrop-blur">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    <span>{movie.rating.toFixed(1)}/10</span>
                  </div>
                )}
              </div>

              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <h2 className="line-clamp-1 text-base font-semibold text-slate-900">
                    {movie.title}
                  </h2>
                  <p className="mt-1 line-clamp-1 text-xs text-slate-500">
                    {movie.genre?.length ? movie.genre.join(" • ") : "Movie"}
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                  <span>{movie.language}</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {movie.durationMins}m
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {hasMore && (
        <div className="flex justify-center">
          <button
            type="button"
            disabled={loading}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-lg border border-slate-200 bg-white px-5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 shadow-sm transition-colors"
          >
            {loading ? "Loading..." : "Load More Movies"}
          </button>
        </div>
      )}
    </div>
  );
}
