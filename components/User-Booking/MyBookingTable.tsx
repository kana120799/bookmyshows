"use client";

import { useState, useEffect } from "react";
import { CheckCircle, Printer, Ticket, X, XCircle } from "lucide-react";
import axios from "axios";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/utils";
import { useRouter } from "next/navigation";

interface Booking {
  id: string;
  show: {
    startTime: string;
    movie?: {
      title: string;
      language: string;
    };
    cinemaHall: {
      name: string;
      cinema?: {
        name: string;
        address?: {
          city: string;
        } | null;
      };
    };
  };
  seats: {
    showSeat: {
      row: string;
      column: string;
      type: string;
    };
  }[];
  payment?: {
    amount: number;
    status: "PENDING" | "COMPLETED" | "FAILED" | "CANCELED";
  } | null;
  ticket?: {
    email: string;
    sentAt: string;
  } | null;
  status: "PENDING" | "CONFIRMED" | "CANCELED";
}

interface BookingTableProps {
  bookings: Booking[];
}

export function MyBookingTable({
  bookings: initialBookings,
}: BookingTableProps) {
  const [filteredBookings, setFilteredBookings] = useState<Booking[]>([]);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const itemsPerPage = 6;
  const [totalPages, setTotalPages] = useState<number>(1);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [activeTicket, setActiveTicket] = useState<Booking | null>(null);
  const router = useRouter();

  useEffect(() => {
    const confirmedAndCanceled = initialBookings
      .filter((b) => b.status === "CONFIRMED" || b.status === "CANCELED")
      .sort(
        (a, b) =>
          new Date(b.show.startTime).getTime() -
          new Date(a.show.startTime).getTime()
      );

    setFilteredBookings(confirmedAndCanceled);
    setTotalPages(
      Math.max(Math.ceil(confirmedAndCanceled.length / itemsPerPage), 1)
    );
  }, [initialBookings]);

  const handleCancelBooking = async (bookingId: string) => {
    if (
      !confirm(
        "Are you sure you want to cancel this booking? Refund will be initiated to your payment method."
      )
    ) {
      return;
    }

    setProcessingId(bookingId);
    try {
      const response = await axios.post("/api/booking/cancel", { bookingId });
      if (response.status === 200) {
        toast.success("Booking canceled and refund initiated.");
        setFilteredBookings((prev) =>
          prev.map((b) =>
            b.id === bookingId
              ? {
                  ...b,
                  status: "CANCELED",
                  payment: b.payment
                    ? { ...b.payment, status: "CANCELED" }
                    : b.payment,
                }
              : b
          )
        );
        router.refresh();
      }
    } catch (error) {
      console.error("Cancellation failed:", error);
      const errMsg = axios.isAxiosError(error)
        ? getErrorMessage(error.response?.data, "Failed to cancel booking")
        : "Failed to cancel booking";
      toast.error(errMsg);
    } finally {
      setProcessingId(null);
    }
  };

  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentBookings = filteredBookings.slice(
    indexOfFirstItem,
    indexOfLastItem
  );

  const handlePageChange = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
    }
  };

  const formatSeats = (booking: Booking) =>
    booking.seats
      .map((s) => `${s.showSeat.row}${s.showSeat.column}`)
      .join(", ");

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {activeTicket && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#F84464] text-white">
              <div className="flex items-center gap-2">
                <Ticket className="w-5 h-5" />
                <h3 className="font-bold">E-Ticket</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveTicket(null)}
                className="p-1 rounded hover:bg-white/20"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-sm">
              <div>
                <p className="text-xs uppercase tracking-wider text-slate-400">
                  Movie
                </p>
                <p className="text-lg font-bold text-slate-900 dark:text-white">
                  {activeTicket.show.movie?.title || "Movie Ticket"}
                </p>
                {activeTicket.show.movie?.language && (
                  <p className="text-xs text-slate-500">
                    {activeTicket.show.movie.language}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <p className="text-xs text-slate-400">Cinema</p>
                  <p className="font-medium text-slate-800 dark:text-slate-200">
                    {activeTicket.show.cinemaHall.cinema?.name ||
                      activeTicket.show.cinemaHall.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {activeTicket.show.cinemaHall.name}
                    {activeTicket.show.cinemaHall.cinema?.address?.city
                      ? `, ${activeTicket.show.cinemaHall.cinema.address.city}`
                      : ""}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-400">Showtime</p>
                  <p className="font-medium text-slate-800 dark:text-slate-200">
                    {new Date(activeTicket.show.startTime).toLocaleString()}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-400">Seats</p>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {formatSeats(activeTicket)}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-400">Amount Paid</p>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    Rs. {activeTicket.payment?.amount?.toFixed(2) || "0.00"}
                  </p>
                </div>
              </div>

              <div className="pt-2 border-t border-dashed border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs text-slate-500">
                <span>Booking ID: {activeTicket.id.slice(0, 12)}</span>
                <span className="font-semibold text-emerald-600">
                  {activeTicket.status}
                </span>
              </div>

              {activeTicket.ticket && (
                <p className="text-xs text-slate-500">
                  Ticket emailed to {activeTicket.ticket.email}
                </p>
              )}

              <button
                type="button"
                onClick={() => window.print()}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-900 text-white font-medium"
              >
                <Printer className="w-4 h-4" />
                Print Ticket
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
        <h2 className="text-2xl font-bold mb-6 text-slate-900 dark:text-white tracking-tight">
          My Bookings
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <th className="py-3 px-4 text-left font-semibold rounded-tl-lg">
                  Movie &amp; Cinema
                </th>
                <th className="py-3 px-4 text-left font-semibold">Show Time</th>
                <th className="py-3 px-4 text-left font-semibold">Seats</th>
                <th className="py-3 px-4 text-left font-semibold">Amount</th>
                <th className="py-3 px-4 text-left font-semibold">Status</th>
                <th className="py-3 px-4 text-left font-semibold rounded-tr-lg">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {currentBookings.length > 0 ? (
                currentBookings.map((booking) => (
                  <tr
                    key={booking.id}
                    className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {booking.show.movie?.title || booking.id.slice(0, 8)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {booking.show.cinemaHall.cinema?.name
                          ? `${booking.show.cinemaHall.cinema.name} • `
                          : ""}
                        {booking.show.cinemaHall.name}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300">
                      {new Date(booking.show.startTime).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300 font-medium">
                      {formatSeats(booking)}
                    </td>
                    <td className="py-3.5 px-4 text-slate-900 dark:text-white font-medium">
                      Rs. {booking.payment?.amount?.toFixed(2) || "N/A"}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          booking.status === "CONFIRMED"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {booking.status === "CONFIRMED" && (
                          <CheckCircle className="w-3.5 h-3.5 mr-1" />
                        )}
                        {booking.status === "CANCELED" && (
                          <XCircle className="w-3.5 h-3.5 mr-1" />
                        )}
                        {booking.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap items-center gap-2">
                        {booking.status === "CONFIRMED" && (
                          <>
                            <button
                              type="button"
                              onClick={() => setActiveTicket(booking)}
                              className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                            >
                              View Ticket
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCancelBooking(booking.id)}
                              disabled={processingId === booking.id}
                              className="bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 rounded-lg text-xs font-medium transition-colors disabled:bg-slate-400"
                            >
                              {processingId === booking.id
                                ? "Processing..."
                                : "Cancel"}
                            </button>
                          </>
                        )}
                        {booking.status === "CANCELED" && (
                          <span className="text-slate-500 text-xs">
                            {booking.payment?.status === "CANCELED"
                              ? "Refunded"
                              : "Canceled"}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={6}
                    className="py-12 text-center text-slate-500 font-medium"
                  >
                    No confirmed or canceled bookings found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {filteredBookings.length > 0 && (
          <div className="pt-4 mt-4 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 text-sm">
            <p className="text-slate-600 dark:text-slate-400">
              Showing{" "}
              <span className="font-medium">{indexOfFirstItem + 1}</span> to{" "}
              <span className="font-medium">
                {Math.min(indexOfLastItem, filteredBookings.length)}
              </span>{" "}
              of{" "}
              <span className="font-medium">{filteredBookings.length}</span>{" "}
              results
            </p>
            <nav className="inline-flex rounded-lg shadow-sm -space-x-px">
              <button
                onClick={() => handlePageChange(currentPage - 1)}
                disabled={currentPage === 1}
                className="px-3 py-1.5 rounded-l-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                Previous
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(
                (page) => (
                  <button
                    key={page}
                    onClick={() => handlePageChange(page)}
                    className={`px-3 py-1.5 border border-slate-200 dark:border-slate-700 ${
                      currentPage === page
                        ? "bg-indigo-50 border-indigo-500 text-indigo-600 font-semibold"
                        : "bg-white dark:bg-slate-900 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {page}
                  </button>
                )
              )}
              <button
                onClick={() => handlePageChange(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="px-3 py-1.5 rounded-r-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                Next
              </button>
            </nav>
          </div>
        )}
      </div>
    </div>
  );
}
