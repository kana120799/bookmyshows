"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { useSelector } from "react-redux";
import { RootState } from "@/GlobalState/store";
import CinemasByCity from "@/components/CinemaByCity";
import SeatsSelection from "@/components/SeatsSelection";
import SelectedSeatsPanel from "@/components/SelectedSeatsPanel";

const MemoizedCinemasByCity = React.memo(CinemasByCity);
const MemoizedSeatsSelection = React.memo(SeatsSelection);
const MemoizedSelectedSeatsPanel = React.memo(SelectedSeatsPanel);

const VALID_VIEWS = new Set(["slot", "seats"]);

export default function Page() {
  const searchParams = useSearchParams();
  const { data: session, status } = useSession();
  const router = useRouter();
  const { selectedCity } = useSelector((state: RootState) => state.city);
  const { id, city: routeCity } = useParams<{ id: string; city: string }>();

  const activeCity = (
    (routeCity && routeCity !== "null" ? decodeURIComponent(routeCity) : null) ||
    selectedCity ||
    "mumbai"
  ).toLowerCase();

  const urlShowId = searchParams.get("showId") ?? "";
  const [showId, setShowId] = useState<string>(urlShowId);
  const [lockSeat, setLockSeat] = useState<boolean>(false);
  const [showPayment, setShowPayment] = useState<boolean>(false);
  const [tempBookId, setTempBookId] = useState<string>("");
  const [bookingData, setBookingData] = useState<
    { column: string; row: string; type: string; id: string; price: number }[]
  >([]);

  const view = searchParams.get("view");
  const effectiveShowId = urlShowId || showId;

  useEffect(() => {
    if (!view || !VALID_VIEWS.has(view)) {
      router.replace(`/customer/${activeCity}/movie/${id}`);
      return;
    }

    if (view === "seats" && !effectiveShowId) {
      router.replace(`/customer/buyticket/${activeCity}/${id}?view=slot`);
    }
  }, [view, effectiveShowId, activeCity, id, router]);

  useEffect(() => {
    if (showId && view === "slot" && status === "authenticated") {
      router.push(
        `/customer/buyticket/${activeCity}/${id}?view=seats&showId=${showId}`
      );
    }
  }, [view, showId, status, activeCity, id, router]);

  const selectedSeats = useMemo(
    () => bookingData.map((seat) => seat.id),
    [bookingData]
  );

  return (
    <>
      {view === "slot" && <MemoizedCinemasByCity setShowId={setShowId} />}
      {view === "seats" && effectiveShowId && !lockSeat && (
        <MemoizedSeatsSelection
          selectedCity={activeCity}
          id={id}
          setBookingData={setBookingData}
          setLockSeat={setLockSeat}
          setTempBookId={setTempBookId}
        />
      )}
      {view === "seats" && effectiveShowId && session && lockSeat && !showPayment && (
        <MemoizedSelectedSeatsPanel
          seats={bookingData}
          setShowPayment={setShowPayment}
          onBackToSeats={() => setLockSeat(false)}
          selectedSeats={selectedSeats}
          tempBookId={tempBookId}
          user={session.user}
          selectedCity={activeCity}
          id={id}
          showId={effectiveShowId}
        />
      )}
    </>
  );
}
