"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { CheckoutSession } from "@/types/stripe";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/utils";

function SuccessContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const sessionId = searchParams.get("session_id");

  const [session, setSession] = useState<CheckoutSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionId) {
      setError("No session ID provided");
      setLoading(false);
      return;
    }

    const fetchSession = async () => {
      try {
        const response = await fetch(
          `/api/checkout/session?session_id=${encodeURIComponent(sessionId)}`
        );
        const data = await response.json();

        if (!response.ok || data.error) {
          setError(
            getErrorMessage(data, "Failed to retrieve session information")
          );
        } else {
          setSession(data.session);
        }
      } catch {
        setError("Failed to retrieve session information");
      } finally {
        setLoading(false);
      }
    };

    fetchSession();
  }, [sessionId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#F84464] mx-auto mb-4" />
          <p className="text-sm text-slate-600">Loading payment information...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8 max-w-md w-full text-center space-y-4">
          <div className="text-rose-500 text-4xl">✕</div>
          <h1 className="text-xl font-bold text-slate-900">
            Could not verify payment
          </h1>
          <p className="text-sm text-slate-600">{error}</p>
          <div className="flex justify-center gap-3 pt-2">
            <Button onClick={() => router.push("/")} variant="outline">
              Return Home
            </Button>
            <Button
              onClick={() => router.push("/customer/mybookings")}
              className="bg-[#F84464] hover:bg-[#e13756] text-white"
            >
              My Bookings
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8 max-w-md w-full text-center space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 text-2xl font-bold">
          ✓
        </div>
        <h1 className="text-2xl font-bold text-slate-900">
          Payment Successful!
        </h1>

        {session && (
          <div className="text-left bg-slate-50 border border-slate-100 rounded-xl p-4 space-y-2 text-sm">
            <h3 className="font-semibold text-slate-800">Payment Details</h3>
            <div className="flex justify-between gap-3">
              <span className="text-slate-500">Session ID</span>
              <span className="font-mono text-xs text-slate-600 truncate">
                {session.id}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Status</span>
              <span className="text-emerald-600 font-semibold uppercase">
                {session.payment_status}
              </span>
            </div>
            {session.customer_email && (
              <div className="flex justify-between gap-3">
                <span className="text-slate-500">Email</span>
                <span className="text-slate-700 truncate">
                  {session.customer_email}
                </span>
              </div>
            )}
          </div>
        )}

        <p className="text-sm text-slate-600">
          Thank you for your purchase! You can view or print your ticket from
          My Bookings.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Button
            onClick={() => router.push("/customer/mybookings")}
            className="bg-[#F84464] hover:bg-[#e13756] text-white"
          >
            View My Tickets
          </Button>
          <Button variant="outline" onClick={() => router.push("/")}>
            Back to Home
          </Button>
          <Button variant="outline" onClick={() => window.print()}>
            Print Receipt
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function SuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#F84464]" />
        </div>
      }
    >
      <SuccessContent />
    </Suspense>
  );
}
