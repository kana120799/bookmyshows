"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import { Calendar, Clock, Copy, Plus, Trash2 } from "lucide-react";
import Loader from "@/components/Loader";

interface ShowRow {
  id: string;
  startTime: string;
  movieName: string;
  cinemaHallName: string;
}

interface RawShowResponse {
  id: string | number;
  startTime: string;
  movie: { title: string };
  cinemaHall: { name: string };
}

export default function ShowsLayout() {
  const [shows, setShows] = useState<ShowRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const router = useRouter();

  const fetchData = async () => {
    try {
      const response = await axios.get("/api/admin/show");
      const rawData: RawShowResponse[] = response.data?.data || [];
      setShows(
        rawData.map((data) => ({
          id: data.id.toString(),
          startTime: data.startTime,
          movieName: data.movie.title,
          cinemaHallName: data.cinemaHall.name,
        }))
      );
    } catch (error) {
      console.error("Error fetching shows:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const deleteShow = async (showId: string) => {
    try {
      setLoading(true);
      await axios.delete(`/api/admin/show/${showId}`);
      await fetchData();
    } catch (error) {
      console.error("Error deleting show:", error);
      setLoading(false);
    }
  };

  const copyId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  if (loading) return <Loader />;

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Shows
          </h1>
          <p className="text-sm text-slate-500">
            Schedule movie screenings and click a show to configure seat pricing.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            router.push("/admin/show/create");
          }}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#F84464] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#e13756] transition-colors"
        >
          <Plus className="h-4 w-4" />
          <span>Add New Show</span>
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  ID
                </th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Movie
                </th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Cinema Hall
                </th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Date
                </th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Start Time
                </th>
                <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {shows.map((item) => (
                <tr
                  key={item.id}
                  onClick={() => {
                    setLoading(true);
                    router.push(`/admin/show/${item.id}`);
                  }}
                  className="cursor-pointer hover:bg-slate-50 transition-colors"
                >
                  <td
                    className="whitespace-nowrap px-5 py-3.5 text-sm text-slate-600"
                    onClick={(e) => {
                      e.stopPropagation();
                      copyId(item.id);
                    }}
                  >
                    <span
                      title={item.id}
                      className="inline-flex items-center gap-1.5 rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700 hover:bg-slate-200"
                    >
                      {item.id.slice(0, 8)}...
                      <Copy className="h-3 w-3 text-slate-400" />
                    </span>
                    {copiedId === item.id && (
                      <span className="ml-2 text-xs font-medium text-emerald-600">
                        Copied
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-sm font-semibold text-slate-900">
                    <span className="hover:text-[#F84464] transition-colors">
                      {item.movieName}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-sm text-slate-600">
                    {item.cinemaHallName}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-sm text-slate-600">
                    {new Date(item.startTime).toLocaleDateString("en-IN", {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-sm text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      {new Date(item.startTime).toLocaleTimeString("en-IN", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteShow(item.id);
                      }}
                      title="Delete show"
                      className="inline-flex items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {shows.length === 0 && (
          <div className="py-14 text-center">
            <Calendar className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-base font-semibold text-slate-900">
              No shows scheduled
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Get started by adding a new movie showtime.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
