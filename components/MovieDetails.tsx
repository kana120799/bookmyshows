"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useDispatch } from "react-redux";
import { Button } from "@/components/ui/button";
import {
  Calendar,
  Clock,
  Film,
  Globe,
  MapPin,
  Share2,
  Star,
  Ticket,
  User,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";
import { setCityToggle } from "@/GlobalState/slices/citySlice";

interface MovieDetailsProps {
  id: string;
  title: string;
  description: string;
  rating?: number;
  voteCount?: number;
  durationMins?: number;
  genre?: string[];
  releaseDate?: string;
  language?: string;
  ageRating?: string;
  Poster?: string;
  Director?: string[];
  Actors?: string[];
  country?: string;
  Year?: number;
  selectedCity?: string;
  session?: {
    user: {
      name: string;
      email: string;
      role: string;
    };
  };
}

function MovieDetails({
  id,
  description,
  title,
  rating = 0,
  voteCount = 0,
  durationMins = 120,
  genre = [],
  releaseDate,
  language = "English",
  ageRating,
  Poster,
  Director = [],
  Actors = [],
  country,
  Year,
  selectedCity,
  session,
}: MovieDetailsProps) {
  const router = useRouter();
  const dispatch = useDispatch();

  const formatDuration = (mins: number) => {
    const hours = Math.floor(mins / 60);
    const minutes = mins % 60;
    return `${hours}h ${minutes > 0 ? `${minutes}m` : ""}`.trim();
  };

  const formattedDate = releaseDate
    ? new Date(releaseDate).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "Coming Soon";

  const handleBookTickets = () => {
    if (!session?.user?.email) {
      toast.warning("Please sign in to book tickets.");
      return;
    }

    if (!selectedCity || selectedCity === "all") {
      toast.info("Choose a city to view cinema showtimes.");
      dispatch(setCityToggle());
      return;
    }

    router.push(
      `/customer/buyticket/${encodeURIComponent(selectedCity.toLowerCase())}/${id}?view=slot`
    );
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("Link copied to clipboard");
    } catch {
      toast.error("Could not copy link");
    }
  };

  return (
    <div className="flex flex-col w-full pb-14">
      <div className="relative overflow-hidden bg-slate-950 text-white">
        {Poster && (
          <div
            className="absolute inset-0 bg-cover bg-center opacity-30 blur-sm scale-105"
            style={{ backgroundImage: `url(${Poster})` }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/80 to-slate-950/60" />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 md:py-14 flex flex-col md:flex-row gap-8 items-start">
          <div className="w-full max-w-[240px] mx-auto md:mx-0 aspect-[2/3] rounded-2xl overflow-hidden shadow-2xl ring-1 ring-white/15 shrink-0 bg-slate-900">
            {Poster ? (
              <div
                className="w-full h-full bg-cover bg-center"
                style={{ backgroundImage: `url(${Poster})` }}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-slate-500">
                <Film className="w-12 h-12" />
              </div>
            )}
          </div>

          <div className="flex-1 space-y-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-300">
                {Year && <span>{Year}</span>}
                {ageRating && (
                  <span className="px-2 py-0.5 rounded bg-white/10 border border-white/15">
                    {ageRating}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {formatDuration(durationMins)}
                </span>
              </div>

              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
                {title}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div className="inline-flex items-center gap-1.5 bg-amber-500/20 border border-amber-400/30 text-amber-300 px-3 py-1 rounded-full text-sm font-semibold">
                <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                <span>{rating ? rating.toFixed(1) : "N/A"} / 10</span>
              </div>
              {voteCount > 0 && (
                <span className="text-sm text-slate-400">
                  {voteCount.toLocaleString()} votes
                </span>
              )}
              {selectedCity && selectedCity !== "all" && (
                <span className="inline-flex items-center gap-1 text-sm text-pink-300">
                  <MapPin className="w-4 h-4 text-[#F84464]" />
                  {selectedCity.charAt(0).toUpperCase() + selectedCity.slice(1)}
                </span>
              )}
            </div>

            {genre && genre.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {genre.map((g, index) => (
                  <span
                    key={index}
                    className="px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-medium"
                  >
                    {g}
                  </span>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-slate-300 max-w-xl">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-slate-400" />
                <span>Released: {formattedDate}</span>
              </div>
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-slate-400" />
                <span>
                  {language}
                  {country ? ` • ${country}` : ""}
                </span>
              </div>
              {Director && Director.length > 0 && (
                <div className="flex items-center gap-2 sm:col-span-2">
                  <User className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Director: {Director.join(", ")}</span>
                </div>
              )}
            </div>

            <p className="text-slate-300 text-sm sm:text-base max-w-2xl leading-relaxed line-clamp-3">
              {description}
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <Button
                onClick={handleBookTickets}
                className="bg-[#F84464] hover:bg-[#e13454] text-white rounded-full px-7 h-11 text-sm font-semibold inline-flex items-center gap-2"
              >
                <Ticket className="w-4 h-4" />
                {selectedCity && selectedCity !== "all"
                  ? "Book Tickets"
                  : "Select City to Book"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleShare}
                className="border-white/25 bg-white/5 hover:bg-white/15 text-white rounded-full px-5 h-11 text-sm"
              >
                <Share2 className="w-4 h-4 mr-2" />
                Share
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 mt-8">
        <Card className="border-slate-200 dark:border-slate-800 shadow-sm">
          <CardContent className="p-6 sm:p-8 space-y-6">
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
                About the Movie
              </h2>
              <p className="text-slate-600 dark:text-slate-300 text-sm sm:text-base leading-relaxed">
                {description}
              </p>
            </div>

            {Actors && Actors.length > 0 && (
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                  <Film className="w-4 h-4 text-[#F84464]" />
                  Cast
                </h3>
                <div className="flex flex-wrap gap-2.5">
                  {Actors.map((actor, index) => (
                    <div
                      key={index}
                      className="flex items-center gap-2.5 bg-slate-100 dark:bg-slate-800 rounded-full pl-1.5 pr-3.5 py-1 text-sm text-slate-700 dark:text-slate-200"
                    >
                      <div className="w-7 h-7 rounded-full bg-[#F84464]/15 text-[#F84464] font-semibold text-xs flex items-center justify-center">
                        {actor.charAt(0).toUpperCase()}
                      </div>
                      <span>{actor}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default MovieDetails;
