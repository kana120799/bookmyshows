"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import axios from "axios";
import { ArrowLeft, Building2, Plus } from "lucide-react";
import Loader from "@/components/Loader";

interface HallItem {
  id: string;
  name: string;
  totalSeats: number;
  cinemaId: string;
  cinema: {
    name: string;
  };
}

export default function HallLayout() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [halls, setHalls] = useState<HallItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const getHallDetails = async () => {
      try {
        setLoading(true);
        const response = await axios.get(`/api/admin/hall/${id}`);
        setHalls(response.data || []);
      } catch (error) {
        console.error("Error fetching halls:", error);
        setHalls([]);
        router.push("/admin/cinema");
      } finally {
        setLoading(false);
      }
    };
    if (id) getHallDetails();
  }, [id, router]);

  if (loading) return <Loader />;

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Cinema Halls
          </h1>
          <p className="text-sm text-slate-500">
            Auditoriums and total seat capacity configured for this cinema.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => router.push("/admin/cinema")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </button>
          <button
            type="button"
            onClick={() => router.push("/admin/cinema/create")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F84464] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#e13756] transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Add Cinema</span>
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Hall ID
                </th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Hall Name
                </th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Total Seats
                </th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Cinema
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {halls.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-slate-600">
                    {item.id}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-sm font-semibold text-slate-900">
                    {item.name}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-sm text-slate-700">
                    {item.totalSeats}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-sm text-slate-600">
                    {item.cinema?.name || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {halls.length === 0 && (
          <div className="py-14 text-center">
            <Building2 className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-base font-semibold text-slate-900">
              No halls found
            </h3>
          </div>
        )}
      </div>
    </div>
  );
}
