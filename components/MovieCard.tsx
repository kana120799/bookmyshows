"use client";

import { useState } from "react";
import { MovieType } from "@/types/movieType";
import Image from "next/image";
import { Film, Star } from "lucide-react";
import { useRouter } from "next/navigation";

interface MovieCardProps {
  data: MovieType;
  selectedCity: string | null;
}

const MovieCard = ({ data, selectedCity }: MovieCardProps) => {
  const router = useRouter();
  const [imgError, setImgError] = useState(false);

  const optimizedImageUrl = data.Poster
    ? `${data.Poster}?_cld_=f_auto,q_auto,w_400`
    : "";

  const citySegment = selectedCity ? selectedCity.toLowerCase() : "all";

  return (
    <div
      onClick={() =>
        router.push(`/customer/${encodeURIComponent(citySegment)}/movie/${data.id}`)
      }
      className="group bg-white dark:bg-slate-900 rounded-2xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 hover:-translate-y-1 w-full h-full border border-slate-200/80 dark:border-slate-800 cursor-pointer flex flex-col"
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden bg-slate-200 dark:bg-slate-800">
        {optimizedImageUrl && !imgError ? (
          <Image
            src={optimizedImageUrl}
            alt={`${data.title} poster`}
            fill
            className="object-cover transition-transform duration-500 group-hover:scale-105"
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
            loading="lazy"
            quality={80}
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950 text-slate-400 p-4 text-center">
            <Film className="w-10 h-10 mb-2 opacity-60" />
            <span className="text-xs font-medium line-clamp-2">{data.title}</span>
          </div>
        )}

        <div className="absolute top-3 right-3 flex items-center bg-black/70 backdrop-blur-md text-white px-2.5 py-1 rounded-full text-xs font-semibold border border-white/15">
          <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 mr-1" />
          <span>{data.rating ? data.rating.toFixed(1) : "N/A"}</span>
        </div>
      </div>

      <div className="p-4 flex flex-col flex-grow">
        <h3 className="font-semibold text-slate-900 dark:text-slate-100 text-base leading-snug line-clamp-1 mb-1 group-hover:text-[#F84464] transition-colors">
          {data.title}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
          {data.language}
        </p>

        <div className="flex flex-wrap gap-1.5 mt-auto">
          {data.genre?.slice(0, 3).map((g, idx) => (
            <span
              key={idx}
              className="text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-md"
            >
              {g}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};

export default MovieCard;
