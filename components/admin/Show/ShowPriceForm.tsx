"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import axios from "axios";
import { ArrowLeft } from "lucide-react";

interface SeatPricing {
  id: string;
  vipPrice: number;
  premiumPrice: number;
  regularPrice: number;
}

export default function ShowPriceForm() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [seatData, setSeatData] = useState<SeatPricing>({
    id: "",
    vipPrice: 0,
    premiumPrice: 0,
    regularPrice: 0,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (id && typeof id === "string") {
      setSeatData((prev) => ({ ...prev, id }));
    }
  }, [id]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setSeatData((prev) => ({
      ...prev,
      [name]: name === "id" ? value : Number(value),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const response = await axios.post("/api/admin/seats", seatData);
      if (response.status >= 200 && response.status < 300) {
        setMessage(response.data.message || "Ticket prices updated successfully.");
      }
    } catch (err) {
      console.error(err);
      setError("Failed to update ticket pricing. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    "mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-sm focus:border-[#F84464] focus:outline-none focus:ring-1 focus:ring-[#F84464]";

  return (
    <div className="mx-auto max-w-lg space-y-6 p-4 sm:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Configure Show Pricing
          </h1>
          <p className="text-sm text-slate-500">
            Set seat tier prices for this screening.
          </p>
        </div>
        <button
          type="button"
          onClick={() => router.push("/admin/show")}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div>
          <label
            htmlFor="event-id"
            className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
          >
            Show ID
          </label>
          <input
            id="event-id"
            type="text"
            name="id"
            value={seatData.id}
            disabled
            className="mt-1 block w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 font-mono text-xs text-slate-500"
          />
        </div>

        <div>
          <label
            htmlFor="vip-price"
            className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
          >
            VIP Price (₹)
          </label>
          <input
            id="vip-price"
            type="number"
            name="vipPrice"
            value={seatData.vipPrice}
            onChange={handleChange}
            min="0"
            step="1"
            required
            className={inputClass}
          />
        </div>

        <div>
          <label
            htmlFor="premium-price"
            className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
          >
            Premium Price (₹)
          </label>
          <input
            id="premium-price"
            type="number"
            name="premiumPrice"
            value={seatData.premiumPrice}
            onChange={handleChange}
            min="0"
            step="1"
            required
            className={inputClass}
          />
        </div>

        <div>
          <label
            htmlFor="regular-price"
            className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
          >
            Regular Price (₹)
          </label>
          <input
            id="regular-price"
            type="number"
            name="regularPrice"
            value={seatData.regularPrice}
            onChange={handleChange}
            min="0"
            step="1"
            required
            className={inputClass}
          />
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}
        {message && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {message}
          </div>
        )}

        <div className="flex items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={loading}
            className="flex-1 rounded-lg bg-[#F84464] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#e13756] disabled:opacity-50 transition-colors"
          >
            {loading ? "Saving..." : "Save Pricing"}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => router.push("/admin/show")}
            className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Back
          </button>
        </div>
      </form>
    </div>
  );
}
