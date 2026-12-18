"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import axios from "axios";
import { ArrowLeft } from "lucide-react";
import Loader from "@/components/Loader";

interface BookingDetailsItem {
  id: string;
  userId: string;
  showId: string;
  status: string;
  user: { name: string; email: string; phone: string | null };
  show: {
    movie: { title: string };
    cinemaHall: { name: string };
    startTime: string;
  };
  seats: {
    showSeat: { row: string; column: string; price: number; type: string };
  }[];
  payment?: {
    amount: number;
    mode: string;
    createdOn: string;
    status: string;
  } | null;
}

export default function BookingDetails() {
  const router = useRouter();
  const { id } = useParams();
  const [booking, setBooking] = useState<BookingDetailsItem | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchBooking = async () => {
      try {
        const response = await axios.get(`/api/admin/booking/${id}`);
        setBooking(response.data.data);
      } catch (error) {
        console.error("Error fetching booking details:", error);
      } finally {
        setLoading(false);
      }
    };
    if (id) fetchBooking();
  }, [id]);

  if (loading) return <Loader />;

  if (!booking) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Booking not found.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Booking Details
          </h1>
          <p className="font-mono text-xs text-slate-500">{booking.id}</p>
        </div>
        <button
          type="button"
          onClick={() => router.push("/admin/booking")}
          className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Bookings</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Booking Summary
            </h2>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                booking.status === "CONFIRMED"
                  ? "bg-emerald-50 text-emerald-700"
                  : booking.status === "CANCELED"
                  ? "bg-rose-50 text-rose-700"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              {booking.status}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs text-slate-500">Movie</p>
              <p className="font-medium text-slate-900">
                {booking.show.movie.title}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Cinema Hall</p>
              <p className="font-medium text-slate-900">
                {booking.show.cinemaHall.name}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Show Time</p>
              <p className="font-medium text-slate-900">
                {new Date(booking.show.startTime).toLocaleString("en-IN", {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Show ID</p>
              <p className="truncate font-mono text-xs text-slate-700">
                {booking.showId}
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <h2 className="border-b border-slate-100 pb-3 text-sm font-semibold text-slate-900">
            Customer Information
          </h2>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs text-slate-500">Name</p>
              <p className="font-medium text-slate-900">{booking.user.name}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Email</p>
              <p className="break-all font-medium text-slate-900">
                {booking.user.email}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Phone</p>
              <p className="font-medium text-slate-900">
                {booking.user.phone || "—"}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">User ID</p>
              <p className="truncate font-mono text-xs text-slate-700">
                {booking.userId}
              </p>
            </div>
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <h2 className="border-b border-slate-100 pb-3 text-sm font-semibold text-slate-900">
          Reserved Seats ({booking.seats.length})
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {booking.seats.map((seat, index) => (
            <div
              key={index}
              className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm"
            >
              <p className="font-semibold text-slate-900">
                Row {seat.showSeat.row} • Seat {seat.showSeat.column}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {seat.showSeat.type} • ₹{seat.showSeat.price}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Payment Details
          </h2>
          {booking.payment && (
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                booking.payment.status === "COMPLETED"
                  ? "bg-emerald-50 text-emerald-700"
                  : booking.payment.status === "REFUNDED"
                  ? "bg-amber-50 text-amber-700"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              {booking.payment.status}
            </span>
          )}
        </div>
        {booking.payment ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-sm">
            <div>
              <p className="text-xs text-slate-500">Amount</p>
              <p className="text-base font-bold text-slate-900">
                ₹{booking.payment.amount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Payment Mode</p>
              <p className="font-medium text-slate-900">
                {booking.payment.mode}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Processed On</p>
              <p className="font-medium text-slate-900">
                {new Date(booking.payment.createdOn).toLocaleString("en-IN", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-500">No payment record found.</p>
        )}
      </section>
    </div>
  );
}
