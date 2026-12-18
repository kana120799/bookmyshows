"use client";

import { MovieType } from "@/types/movieType";
import React, { useEffect, useState, useCallback } from "react";
import MovieCard from "./MovieCard";
import { Film, Sparkles, X } from "lucide-react";
import { RootState } from "@/GlobalState/store";
import { useDispatch, useSelector } from "react-redux";
import { setMovieSearch } from "@/GlobalState/slices/searchMovieSlice";
import { MovieGridSkeleton } from "./MovieSkeleton";

interface MovieResponse {
  data: MovieType[];
  hasMore: boolean;
}

function MovieList() {
  const dispatch = useDispatch();
  const [list, setList] = useState<MovieType[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [page, setPage] = useState<number>(1);
  const [hasMore, setHasMore] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedGenre, setSelectedGenre] = useState<string>("");
  const [selectedLanguage, setSelectedLanguage] = useState<string>("");
  const [semanticPrompt, setSemanticPrompt] = useState<string>("");
  const [activeSemantic, setActiveSemantic] = useState<string>("");
  const [searchStrategy, setSearchStrategy] = useState<string | null>(null);

  const { selectedCity } = useSelector((state: RootState) => state.city);
  const movieSearch = useSelector((state: RootState) => state.search);

  const genreOptions = [
    "All Genres",
    "Action",
    "Comedy",
    "Crime",
    "Drama",
    "Romance",
    "Sci-Fi",
    "Thriller",
  ];

  const moviesPerPage = 8;

  const fetchMovies = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      if (activeSemantic) {
        const params = new URLSearchParams({
          q: activeSemantic,
          ...(selectedGenre ? { genre: selectedGenre } : {}),
          ...(selectedLanguage ? { language: selectedLanguage } : {}),
          limit: "12",
        });
        const response = await fetch(`/api/movie/search?${params.toString()}`);
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        const json = await response.json();
        setList(json.results ?? []);
        setSearchStrategy(json.strategy ?? "lexical");
        setHasMore(false);
        return;
      }

      setSearchStrategy(null);
      const queryParams = new URLSearchParams({
        page: page.toString(),
        limit: moviesPerPage.toString(),
        genre: selectedGenre,
        language: selectedLanguage,
        search: movieSearch,
      }).toString();

      const response = await fetch(`/api/movie?${queryParams}`);
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const responseData: MovieResponse = await response.json();
      const { data, hasMore: more } = responseData;
      setList((prev) => (page === 1 ? data : [...prev, ...data]));
      setHasMore(more);
    } catch (err) {
      console.error("Failed to fetch movies:", err);
      setError("Failed to fetch movies. Please try again later.");
    } finally {
      setLoading(false);
    }
  }, [page, selectedGenre, selectedLanguage, movieSearch, activeSemantic]);

  useEffect(() => {
    fetchMovies();
  }, [fetchMovies]);

  useEffect(() => {
    setList([]);
    setPage(1);
  }, [selectedCity, selectedGenre, selectedLanguage, movieSearch, activeSemantic]);

  const handleSemanticSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveSemantic(semanticPrompt.trim());
  };

  const resetFilters = () => {
    dispatch(setMovieSearch(""));
    setSelectedGenre("");
    setSelectedLanguage("");
    setSemanticPrompt("");
    setActiveSemantic("");
    setSearchStrategy(null);
    setPage(1);
    setList([]);
  };

  const initialLoading = loading && page === 1;
  const isFiltersActive =
    selectedGenre !== "" ||
    selectedLanguage !== "" ||
    movieSearch !== "" ||
    activeSemantic !== "";

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-[#F84464]/10 rounded-lg">
            <Film className="h-5 w-5 text-[#F84464]" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Explore Movies
            </h2>
            {searchStrategy && (
              <p className="text-xs text-indigo-600 dark:text-indigo-400 font-medium">
                AI Search ({searchStrategy}) for &ldquo;{activeSemantic}&rdquo;
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <form onSubmit={handleSemanticSubmit} className="flex items-center gap-1.5">
            <div className="relative">
              <Sparkles className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-indigo-500" />
              <input
                type="text"
                value={semanticPrompt}
                onChange={(e) => setSemanticPrompt(e.target.value)}
                placeholder="AI mood search (e.g. mind-bending sci-fi)"
                className="pl-8 pr-3 py-2 w-60 sm:w-64 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <button
              type="submit"
              className="px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors"
            >
              Ask AI
            </button>
          </form>

          <select
            className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F84464]"
            value={selectedGenre}
            onChange={(e) => setSelectedGenre(e.target.value)}
          >
            {genreOptions.map((genre) => (
              <option key={genre} value={genre === "All Genres" ? "" : genre}>
                {genre}
              </option>
            ))}
          </select>

          <select
            className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F84464]"
            value={selectedLanguage}
            onChange={(e) => setSelectedLanguage(e.target.value)}
          >
            <option value="">All Languages</option>
            <option value="Hindi">Hindi</option>
            <option value="English">English</option>
            <option value="Telugu">Telugu</option>
          </select>

          {isFiltersActive && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-medium bg-slate-900 text-white dark:bg-white dark:text-slate-900 hover:opacity-90 transition-opacity"
            >
              <X className="h-3.5 w-3.5" />
              Reset
            </button>
          )}
        </div>
      </div>

      {initialLoading ? (
        <MovieGridSkeleton count={8} />
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-16 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <p className="text-sm text-rose-600 mb-4">{error}</p>
          <button
            type="button"
            onClick={fetchMovies}
            className="px-5 py-2 bg-[#F84464] text-white rounded-full text-sm font-medium"
          >
            Retry
          </button>
        </div>
      ) : list.length > 0 ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {list.map((data) => (
              <MovieCard key={data.id} data={data} selectedCity={selectedCity} />
            ))}
          </div>

          {hasMore && !loading && (
            <div className="flex justify-center mt-10">
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                className="px-6 py-2.5 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium transition-colors"
              >
                Load More Movies
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-col items-center justify-center py-20 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <Film className="h-10 w-10 text-slate-400 mb-3" />
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-1">
            No movies found
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mb-5">
            Try clearing your search or filters to go back to all movies.
          </p>
          {isFiltersActive && (
            <button
              type="button"
              onClick={resetFilters}
              className="px-5 py-2.5 rounded-full bg-[#F84464] hover:bg-[#e13454] text-white text-sm font-medium transition-colors"
            >
              Back to All Movies
            </button>
          )}
        </div>
      )}
    </section>
  );
}

export default MovieList;
