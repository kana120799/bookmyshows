"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import { ChevronLeft, ChevronRight, Copy, Ticket } from "lucide-react";
import Loader from "@/components/Loader";

interface BookingItem {
  id: string;
  userId: string;
  showId: string;
  status?: string;
  user?: { name?: string; email?: string };
  show?: { movie?: { title?: string }; cinemaHall?: { name?: string } };
  seats: { id: string }[];
  payment?: { amount: number; status?: string } | null;
}

export default function BookingLayout() {
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const itemsPerPage = 10;
  const router = useRouter();

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const response = await axios.get(
          `/api/admin/booking?page=${currentPage}&limit=${itemsPerPage}`
        );
        setBookings(response.data.data || []);
        const totalItems = response.data.total || 0;
        setTotalCount(totalItems);
        setTotalPages(Math.max(1, Math.ceil(totalItems / itemsPerPage)));
      } catch (error) {
        console.error("Error fetching bookings:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [currentPage]);

  const copyId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  if (loading) return <Loader />;

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Bookings
        </h1>
        <p className="text-sm text-slate-500">
          Inspect ticket reservations, seat counts, and payment amounts.
        </p>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Booking ID
                </th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Movie / User
                </th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Status
                </th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Seats
                </th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {bookings.map((booking) => (
                <tr
                  key={booking.id}
                  onClick={() => {
                    setLoading(true);
                    router.push(`/admin/booking/${booking.id}`);
                  }}
                  className="cursor-pointer hover:bg-slate-50 transition-colors"
                >
                  <td
                    className="whitespace-nowrap px-5 py-3.5 text-sm text-slate-600"
                    onClick={(e) => {
                      e.stopPropagation();
                      copyId(booking.id);
                    }}
                  >
                    <span
                      title={booking.id}
                      className="inline-flex items-center gap-1.5 rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700 hover:bg-slate-200"
                    >
                      {booking.id.slice(0, 8)}...
                      <Copy className="h-3 w-3 text-slate-400" />
                    </span>
                    {copiedId === booking.id && (
                      <span className="ml-2 text-xs font-medium text-emerald-600">
                        Copied
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-sm">
                    <div className="font-semibold text-slate-900">
                      {booking.show?.movie?.title || `Show ${booking.showId.slice(0, 8)}`}
                    </div>
                    <div className="text-xs text-slate-500">
                      {booking.user?.name || booking.user?.email || `User ${booking.userId.slice(0, 8)}`}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        booking.status === "CONFIRMED"
                          ? "bg-emerald-50 text-emerald-700"
                          : booking.status === "CANCELED"
                          ? "bg-rose-50 text-rose-700"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {booking.status || "RECORDED"}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-sm text-slate-700">
                    {booking.seats?.length ?? 0}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-sm font-semibold text-slate-900">
                    {booking.payment ? `₹${booking.payment.amount}` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {bookings.length === 0 && (
          <div className="py-14 text-center">
            <Ticket className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-base font-semibold text-slate-900">
              No bookings found
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Customer ticket bookings will appear here once created.
            </p>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3">
            <p className="text-xs text-slate-600">
              Page <span className="font-semibold">{currentPage}</span> of{" "}
              <span className="font-semibold">{totalPages}</span> ({totalCount}{" "}
              total)
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Previous
              </button>
              <button
                type="button"
                disabled={currentPage === totalPages}
                onClick={() =>
                  setCurrentPage((p) => Math.min(totalPages, p + 1))
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
