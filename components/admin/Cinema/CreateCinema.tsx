"use client";

import { ChangeEvent, FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";

interface Seat {
  id: string;
  type: "REGULAR" | "PREMIUM" | "VIP";
}

interface SeatLayout {
  seats: { [row: string]: (Seat | null)[] };
  totalSeats: number;
}

interface CinemaHallForm {
  name: string;
  seats: SeatLayout | null;
}

interface CinemaForm {
  name: string;
  address: { street: string; city: string; state: string; zipCode: string };
  halls: CinemaHallForm[];
}

export default function CreateCinema() {
  const [formData, setFormData] = useState<CinemaForm>({
    name: "",
    address: { street: "", city: "", state: "", zipCode: "" },
    halls: [{ name: "", seats: null }],
  });

  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleHallChange = (
    index: number,
    field: keyof CinemaHallForm,
    value: string | SeatLayout | null
  ) => {
    const newHalls = [...formData.halls];
    newHalls[index] = { ...newHalls[index], [field]: value };
    setFormData({ ...formData, halls: newHalls });
  };

  const handleFileChange = (index: number, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const jsonData: SeatLayout = JSON.parse(
          event.target?.result as string
        );
        if (jsonData.seats && typeof jsonData.totalSeats === "number") {
          setError(null);
          handleHallChange(index, "seats", jsonData);
        } else {
          setError(
            "Invalid JSON format. Must contain 'seats' and 'totalSeats'."
          );
        }
      } catch (err) {
        setError(`Failed to parse JSON file: ${err}`);
      }
    };
    reader.readAsText(file);
  };

  const addHall = () => {
    setFormData({
      ...formData,
      halls: [...formData.halls, { name: "", seats: null }],
    });
  };

  const removeHall = (index: number) => {
    setFormData({
      ...formData,
      halls: formData.halls.filter((_, i) => i !== index),
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const response = await axios.post("/api/admin/cinema", formData);
      if (response.status >= 200 && response.status < 300) {
        router.push("/admin/cinema");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create cinema");
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    "mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-sm focus:border-[#F84464] focus:outline-none focus:ring-1 focus:ring-[#F84464]";

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Create New Cinema
          </h1>
          <p className="text-sm text-slate-500">
            Register a cinema venue, address, and hall seat JSON layouts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => router.push("/admin/cinema")}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <section className="space-y-4">
          <div>
            <label
              htmlFor="name"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Cinema Name
            </label>
            <input
              type="text"
              id="name"
              placeholder="e.g. PVR Phoenix Marketcity"
              value={formData.name}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              className={inputClass}
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="street"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                Street
              </label>
              <input
                type="text"
                id="street"
                placeholder="Street address"
                value={formData.address.street}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    address: { ...formData.address, street: e.target.value },
                  })
                }
                className={inputClass}
                required
              />
            </div>
            <div>
              <label
                htmlFor="city"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                City
              </label>
              <input
                type="text"
                id="city"
                placeholder="City"
                value={formData.address.city}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    address: { ...formData.address, city: e.target.value },
                  })
                }
                className={inputClass}
                required
              />
            </div>
            <div>
              <label
                htmlFor="state"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                State
              </label>
              <input
                type="text"
                id="state"
                placeholder="State"
                value={formData.address.state}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    address: { ...formData.address, state: e.target.value },
                  })
                }
                className={inputClass}
                required
              />
            </div>
            <div>
              <label
                htmlFor="zipCode"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                Zip Code
              </label>
              <input
                type="text"
                id="zipCode"
                placeholder="Zip Code"
                value={formData.address.zipCode}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    address: { ...formData.address, zipCode: e.target.value },
                  })
                }
                className={inputClass}
                required
              />
            </div>
          </div>
        </section>

        <section className="space-y-4 border-t border-slate-100 pt-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Cinema Halls
            </h2>
            <button
              type="button"
              onClick={addHall}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Hall
            </button>
          </div>

          {formData.halls.map((hall, index) => (
            <div
              key={index}
              className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-end"
            >
              <div className="flex-1">
                <label
                  htmlFor={`hall-name-${index}`}
                  className="block text-xs font-semibold text-slate-600"
                >
                  Hall Name
                </label>
                <input
                  type="text"
                  id={`hall-name-${index}`}
                  placeholder="Screen 1 / IMAX"
                  value={hall.name}
                  onChange={(e) =>
                    handleHallChange(index, "name", e.target.value)
                  }
                  className={inputClass}
                  required
                />
              </div>
              <div className="flex-1">
                <label
                  htmlFor={`seat-layout-${index}`}
                  className="block text-xs font-semibold text-slate-600"
                >
                  Seat Layout (JSON)
                </label>
                <input
                  type="file"
                  id={`seat-layout-${index}`}
                  accept=".json"
                  onChange={(e) => handleFileChange(index, e)}
                  className="mt-1 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-rose-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#F84464] hover:file:bg-rose-100"
                  required
                />
                {hall.seats && (
                  <p className="mt-1 text-xs font-medium text-emerald-600">
                    Loaded: {hall.seats.totalSeats} seats
                  </p>
                )}
              </div>
              {formData.halls.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeHall(index)}
                  className="inline-flex items-center gap-1 rounded-lg p-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Remove</span>
                </button>
              )}
            </div>
          ))}
        </section>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="flex items-center gap-3 border-t border-slate-100 pt-4">
          <button
            type="submit"
            disabled={loading}
            className="flex-1 rounded-lg bg-[#F84464] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#e13756] disabled:opacity-50 transition-colors"
          >
            {loading ? "Creating..." : "Create Cinema"}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => router.push("/admin/cinema")}
            className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
