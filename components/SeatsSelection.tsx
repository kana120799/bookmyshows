"use client";

import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Sparkles } from "lucide-react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/utils";
import Loader from "./Loader";

interface ShowSeat {
  id: string;
  isReserved: boolean;
  status: "AVAILABLE" | "LOCKED" | "RESERVED" | "BOOKED";
  price: number;
  showId: string;
  row: string;
  column: string;
  type: "REGULAR" | "PREMIUM" | "VIP";
}

interface BookingData {
  column: string;
  row: string;
  type: string;
  price: number;
  id: string;
}

const SeatsSelection = ({
  id,
  selectedCity,
  setLockSeat,
  setBookingData,
  setTempBookId,
}: {
  selectedCity: string | null;
  id: string;
  setLockSeat: (value: boolean) => void;
  setTempBookId: (value: string) => void;
  setBookingData: (value: BookingData[]) => void;
}) => {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { data: session } = useSession();

  const showId = searchParams.get("showId");
  const [seats, setSeats] = useState<ShowSeat[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [advisorCount, setAdvisorCount] = useState<number>(2);
  const [advisorTier, setAdvisorTier] = useState<string>("");
  const [advising, setAdvising] = useState<boolean>(false);
  const [advisorNote, setAdvisorNote] = useState<string | null>(null);

  const fetchSeats = useCallback(async () => {
    if (!showId) return;
    try {
      const response = await fetch(`/api/admin/seats/${showId}`, {
        cache: "no-store",
      });
      const responseData = await response.json();
      setSeats(responseData.data ?? []);
    } catch (error) {
      console.error("Error fetching seats:", error);
      toast.error("Failed to load seats. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [showId]);

  useEffect(() => {
    fetchSeats();
  }, [fetchSeats]);

  const isSeatUnavailable = (seat: ShowSeat) =>
    seat.isReserved || seat.status !== "AVAILABLE";

  const handleSeatClick = (seat: ShowSeat) => {
    if (isSeatUnavailable(seat)) {
      toast.warning(`Seat ${seat.row}${seat.column} is already reserved.`);
      return;
    }

    setSelectedSeats((prev) => {
      if (prev.includes(seat.id)) {
        return prev.filter((seatId) => seatId !== seat.id);
      }
      if (prev.length >= 3) {
        toast.warning("You can only book up to 3 seats at a time.");
        return prev;
      }
      return [...prev, seat.id];
    });
  };

  const getSeatStyles = (seat: ShowSeat) => {
    const base =
      "w-10 h-10 rounded-lg text-xs font-semibold transition-all duration-150 flex items-center justify-center";

    if (isSeatUnavailable(seat)) {
      return `${base} bg-slate-300 dark:bg-slate-800 text-slate-500 line-through opacity-60 cursor-not-allowed`;
    }

    if (selectedSeats.includes(seat.id)) {
      return `${base} bg-emerald-500 text-white ring-2 ring-emerald-300 scale-105 shadow-md`;
    }

    const tierStyles = {
      VIP: "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-700 hover:bg-rose-100",
      PREMIUM:
        "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-700 hover:bg-indigo-100",
      REGULAR:
        "bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border border-sky-300 dark:border-sky-700 hover:bg-sky-100",
    };

    return `${base} ${tierStyles[seat.type]}`;
  };

  const seatsByRow = seats.reduce((acc, seat) => {
    acc[seat.row] = acc[seat.row] || [];
    acc[seat.row].push(seat);
    return acc;
  }, {} as Record<string, ShowSeat[]>);

  async function lockSeats(bookingData: BookingData[]) {
    if (!session?.user?.id) {
      toast.warning("Please sign in to lock and book seats.");
      return;
    }

    const total = bookingData.reduce((sum, seat) => sum + (seat?.price || 0), 0);
    const finalAmount = total * 1.15;
    if (finalAmount <= 0 || submitting) return;

    setSubmitting(true);
    try {
      const lockResponse = await axios.post(
        `/api/booking?selectedSeatIds=${bookingData
          .map((seat) => seat.id)
          .join(",")}&total=${finalAmount}&showId=${showId}&userId=${
          session.user.id
        }`
      );
      setBookingData(bookingData);
      setTempBookId(lockResponse.data.tempBookingId);
      setLockSeat(true);
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const status = error.response?.status;
        const message = getErrorMessage(error.response?.data, "");

        if (status === 401) {
          toast.warning("Please sign in to continue booking.");
          return;
        }
        if (status === 429) {
          toast.error(message || "Too many attempts. Please wait a moment.");
          return;
        }
        if (status && status >= 500) {
          toast.error(
            message || "Server timed out while locking seats. Please try again."
          );
          return;
        }
        toast.error(
          message || "Selected seats are no longer available. Refreshing..."
        );
      } else {
        toast.error("Could not reserve selected seats. Refreshing...");
      }

      setSelectedSeats([]);
      await fetchSeats();
    } finally {
      setSubmitting(false);
    }
  }

  const handleSuggestSeats = async () => {
    if (!showId || advising) return;
    setAdvising(true);
    setAdvisorNote(null);
    try {
      const res = await fetch(`/api/seats/${showId}/advise`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          count: advisorCount,
          preferredTier: advisorTier || undefined,
          preferCenter: true,
        }),
      });
      const data = await res.json();
      if (data?.recommendation?.seatIds?.length) {
        setSelectedSeats(data.recommendation.seatIds);
      }
      if (data?.explanation) {
        setAdvisorNote(data.explanation);
      }
    } catch {
      setAdvisorNote("Could not generate a seat suggestion right now.");
    } finally {
      setAdvising(false);
    }
  };

  if (loading) {
    return <Loader />;
  }

  const selectedSeatObjects = seats.filter(
    (s) => selectedSeats.includes(s.id) && !isSeatUnavailable(s)
  );
  const selectedTotal = selectedSeatObjects.reduce((sum, s) => sum + s.price, 0);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <button
        type="button"
        onClick={() =>
          router.push(
            `/customer/buyticket/${(selectedCity || "mumbai").toLowerCase()}/${id}?view=slot`
          )
        }
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Showtimes
      </button>

      {/* Smart Seat Advisor */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-semibold text-sm text-indigo-600 dark:text-indigo-400">
            <Sparkles className="w-4 h-4" />
            Smart Seat Advisor
          </span>
          <select
            value={advisorCount}
            onChange={(e) => setAdvisorCount(Number(e.target.value))}
            className="border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 rounded-lg px-2.5 py-1.5 text-sm"
          >
            <option value={1}>1 Seat</option>
            <option value={2}>2 Seats</option>
            <option value={3}>3 Seats</option>
          </select>
          <select
            value={advisorTier}
            onChange={(e) => setAdvisorTier(e.target.value)}
            className="border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 rounded-lg px-2.5 py-1.5 text-sm"
          >
            <option value="">Best View (Any Tier)</option>
            <option value="VIP">VIP</option>
            <option value="PREMIUM">Premium</option>
            <option value="REGULAR">Regular</option>
          </select>
        </div>

        <button
          type="button"
          onClick={handleSuggestSeats}
          disabled={advising}
          className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-400 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
        >
          {advising ? "Finding best seats..." : "Suggest Best Seats"}
        </button>

        {advisorNote && (
          <p className="w-full text-sm text-indigo-900 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/40 px-3.5 py-2 rounded-xl">
            {advisorNote}
          </p>
        )}
      </div>

      {/* Screen & Seat Grid */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-sm space-y-8 overflow-x-auto">
        <div className="max-w-md mx-auto text-center space-y-2">
          <div className="h-2.5 w-full bg-gradient-to-r from-slate-200 via-slate-400 to-slate-200 dark:from-slate-800 dark:via-slate-500 dark:to-slate-800 rounded-full shadow-sm" />
          <p className="text-[11px] font-semibold tracking-widest text-slate-400 uppercase">
            Screen This Way
          </p>
        </div>

        <div className="grid gap-3 justify-center min-w-max">
          {Object.entries(seatsByRow)
            .sort(([rowA], [rowB]) => rowA.localeCompare(rowB))
            .map(([row, rowSeats]) => (
              <div key={row} className="flex items-center gap-3">
                <span className="w-8 h-8 flex items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold">
                  {row}
                </span>
                <div className="flex gap-2">
                  {rowSeats
                    .sort((a, b) => a.column.localeCompare(b.column))
                    .map((seat) => (
                      <button
                        key={seat.id}
                        type="button"
                        onClick={() => handleSeatClick(seat)}
                        disabled={isSeatUnavailable(seat) || submitting}
                        className={getSeatStyles(seat)}
                        title={
                          isSeatUnavailable(seat)
                            ? `Seat ${seat.column} — Reserved / Unavailable`
                            : `Row ${seat.row} Seat ${seat.column} — Rs. ${seat.price} (${seat.type})`
                        }
                      >
                        {seat.column}
                      </button>
                    ))}
                </div>
              </div>
            ))}
        </div>

        <div className="flex flex-wrap justify-center gap-5 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
          {[
            { color: "bg-rose-400", label: "VIP" },
            { color: "bg-indigo-400", label: "Premium" },
            { color: "bg-sky-400", label: "Regular" },
            { color: "bg-emerald-500", label: "Selected" },
            { color: "bg-slate-300", label: "Reserved" },
          ].map(({ color, label }) => (
            <div key={label} className="flex items-center gap-2">
              <span className={`w-3.5 h-3.5 rounded ${color}`} />
              <span>{label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Selected Seats Action Bar */}
      {selectedSeatObjects.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {selectedSeatObjects
                .map((s) => `${s.row}-${s.column} (${s.type})`)
                .join(", ")}
            </p>
            <p className="text-xs text-slate-500">
              Base Total: Rs. {selectedTotal.toFixed(2)} (+ 15% convenience fee at summary)
            </p>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              const bookingData = selectedSeatObjects.map((seat) => ({
                column: seat.column,
                row: seat.row,
                type: seat.type,
                price: seat.price,
                id: seat.id,
              }));
              void lockSeats(bookingData);
            }}
            className="bg-[#F84464] hover:bg-[#e13454] disabled:bg-slate-400 text-white font-semibold text-sm px-6 py-3 rounded-xl transition-colors"
          >
            {submitting
              ? "Locking seats..."
              : `Proceed to Booking (${selectedSeatObjects.length} ${
                  selectedSeatObjects.length === 1 ? "Seat" : "Seats"
                })`}
          </button>
        </div>
      )}
    </div>
  );
};

export default SeatsSelection;
