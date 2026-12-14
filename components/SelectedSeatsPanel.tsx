"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { InfoIcon } from "lucide-react";
import { Separator } from "@/components/ui/separator";
import Loader from "./Loader";
import { useDispatch } from "react-redux";
import { setSelectedSeatsData } from "@/GlobalState/slices/selectedSeatSlice";
import { useRouter } from "next/navigation";

interface ShowSeat {
  id: string;
  price: number;
  row: string;
  column: string;
}

interface SelectedSeatsPanelProps {
  selectedSeats: string[];
  seats: ShowSeat[];
  tempBookId: string;
  selectedCity: string | null;
  id: string;
  showId: string;
  setShowPayment: (value: boolean) => void;
  user: {
    name: string;
    id: string;
    email: string;
    role: string;
  };
}

const SelectedSeatsPanel = ({
  selectedSeats,
  seats,
  tempBookId,
  selectedCity,
  id,
  setShowPayment,
  user,
}: SelectedSeatsPanelProps) => {
  const router = useRouter();
  const dispatch = useDispatch();
  const [isLoad, setIsLoad] = useState<boolean>(false);

  const totalPrice = seats.reduce((sum, seat) => sum + (seat?.price || 0), 0);
  const convenienceFee = selectedSeats.length > 0 ? totalPrice * 0.15 : 0;
  const finalAmount = totalPrice + convenienceFee;

  const getSelectedSeatsText = () => {
    if (selectedSeats.length === 0) return "";
    const labels = selectedSeats
      .map((seatId) => {
        const seat = seats.find((s) => s.id === seatId);
        return seat ? `${seat.row}-${seat.column}` : "";
      })
      .filter(Boolean);
    return `${labels.join(", ")} (${selectedSeats.length} Tickets)`;
  };

  async function createCheckoutSession(
    tempBookingId: string,
    bookingId: string
  ) {
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tempBookingId, bookingId }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to create checkout session");
      }

      if (data.url) {
        window.location.href = data.url;
      }
    } catch (error) {
      console.error("Checkout error:", error);
      alert(error instanceof Error ? error.message : "Something went wrong");
      setIsLoad(false);
    }
  }

  async function lockPendingPayment() {
    if (!finalAmount || !user || !tempBookId) return;
    setIsLoad(true);

    try {
      const res = await fetch("/api/stripe/lockpayment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tempBookingId: tempBookId,
          userDetails: {
            id: user.id,
            email: user.email,
            role: user.role,
            name: user.name,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.data?.bookingId) {
        throw new Error(data?.error || "Failed to reserve booking");
      }

      dispatch(
        setSelectedSeatsData({
          totalAmount: finalAmount,
          tempBookingId: tempBookId,
          user: {
            id: user.id,
            email: user.email,
            role: user.role,
            name: user.name,
          },
          bookingId: data.data.bookingId,
          paymentId: data.data.paymentId,
        })
      );
      setShowPayment(true);
      await createCheckoutSession(tempBookId, data.data.bookingId);
    } catch (err) {
      console.error("Payment error:", err);
      alert(err instanceof Error ? err.message : "Payment Issue");
      router.push("/");
    }
  }

  if (isLoad) return <Loader />;
  if (selectedSeats.length <= 0) {
    router.push(`/customer/${(selectedCity || "all").toLowerCase()}/movie/${id}`);
    return null;
  }

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <Card className="rounded-2xl overflow-hidden shadow-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <CardContent className="p-0">
          <div className="p-6 space-y-4">
            <h2 className="text-lg font-bold tracking-wide text-[#F84464]">
              BOOKING SUMMARY
            </h2>

            <div className="flex justify-between text-sm">
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {getSelectedSeatsText()}
              </span>
              <span className="font-semibold">Rs. {totalPrice.toFixed(2)}</span>
            </div>

            <div className="flex justify-between items-center text-sm text-slate-600 dark:text-slate-400">
              <div className="flex items-center gap-1.5">
                <InfoIcon className="w-4 h-4 text-slate-400" />
                <span>Convenience fees (15%)</span>
              </div>
              <span>Rs. {convenienceFee.toFixed(2)}</span>
            </div>

            <Separator />

            <div className="flex justify-between text-base font-bold text-slate-900 dark:text-white">
              <span>Amount Payable</span>
              <span>Rs. {finalAmount.toFixed(2)}</span>
            </div>
          </div>

          <div className="p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-100 dark:border-slate-800">
            <Button
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white h-11 rounded-xl font-semibold text-sm"
              onClick={lockPendingPayment}
            >
              Proceed to Payment
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default SelectedSeatsPanel;
