"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import axios from "axios";
import Loader from "@/components/Loader";

interface ShowSeat {
  id: string;
  isReserved: boolean;
  status: "AVAILABLE" | "RESERVED" | "LOCKED";
  price: number;
  showId: string;
  row: string;
  column: string;
  type: "REGULAR" | "PREMIUM" | "VIP";
}

export default function AdminSeatsView() {
  const { id: showId } = useParams<{ id: string }>();
  const [seats, setSeats] = useState<ShowSeat[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchSeats = async () => {
      try {
        const response = await axios.get(`/api/admin/seats/${showId}`);
        setSeats(response.data.data || []);
      } catch (error) {
        console.error("Error fetching seats:", error);
      } finally {
        setLoading(false);
      }
    };
    if (showId) fetchSeats();
  }, [showId]);

  const getSeatStyles = (seat: ShowSeat) => {
    const base =
      "w-9 h-9 rounded-md text-xs font-semibold text-white transition-colors";
    if (seat.isReserved || seat.status !== "AVAILABLE") {
      return `${base} bg-slate-300 text-slate-500 cursor-not-allowed`;
    }
    const tierStyles: Record<ShowSeat["type"], string> = {
      VIP: "bg-[#F84464]",
      PREMIUM: "bg-indigo-600",
      REGULAR: "bg-emerald-600",
    };
    return `${base} ${tierStyles[seat.type]}`;
  };

  const seatsByRow = seats.reduce((acc, seat) => {
    acc[seat.row] = acc[seat.row] || [];
    acc[seat.row].push(seat);
    return acc;
  }, {} as Record<string, ShowSeat[]>);

  if (loading) return <Loader />;

  return (
    <div className="mx-auto max-w-5xl space-y-8 p-4 sm:p-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-8">
        <div className="text-center space-y-2">
          <div className="mx-auto h-2.5 w-3/4 rounded-full bg-slate-300" />
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
            Screen This Way
          </p>
        </div>

        <div className="space-y-3 overflow-x-auto pb-2">
          {Object.entries(seatsByRow).map(([row, rowSeats]) => (
            <div key={row} className="flex items-center justify-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs font-bold text-slate-700">
                {row}
              </span>
              <div className="flex gap-2">
                {rowSeats
                  .slice()
                  .sort((a, b) => Number(a.column) - Number(b.column))
                  .map((seat) => (
                    <button
                      key={seat.id}
                      type="button"
                      disabled={seat.isReserved || seat.status !== "AVAILABLE"}
                      className={getSeatStyles(seat)}
                      title={`Row ${seat.row} Seat ${seat.column} — ₹${seat.price} (${seat.type})`}
                    >
                      {seat.column}
                    </button>
                  ))}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap justify-center gap-6 border-t border-slate-100 pt-4 text-xs text-slate-600">
          {[
            { color: "bg-[#F84464]", label: "VIP" },
            { color: "bg-indigo-600", label: "Premium" },
            { color: "bg-emerald-600", label: "Regular" },
            { color: "bg-slate-300", label: "Reserved / Locked" },
          ].map(({ color, label }) => (
            <div key={label} className="flex items-center gap-2">
              <span className={`h-3.5 w-3.5 rounded ${color}`} />
              <span>{label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
