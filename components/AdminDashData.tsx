"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import {
  Building2,
  CalendarCheck,
  IndianRupee,
  RefreshCw,
  Sparkles,
  Users,
  Activity,
} from "lucide-react";

interface SeatUtilizationItem {
  name: string;
  occupied: number;
}

interface DashboardProps {
  data: {
    seatUtilization: SeatUtilizationItem[];
    totalUsers: number;
    totalBookings: number;
    totalRevenue: number;
    totalCinemas: number;
  } | null;
}

interface OpsStatus {
  queues: {
    seatExpiry: Record<string, number>;
    notifications: Record<string, number>;
  };
  outbox: {
    pending: number;
    failed: number;
    published: number;
  };
}

export default function AdminDashData({ data }: DashboardProps) {
  const [opsStatus, setOpsStatus] = useState<OpsStatus | null>(null);
  const [opsLoading, setOpsLoading] = useState(false);
  const [opsMessage, setOpsMessage] = useState<string | null>(null);
  const [opsError, setOpsError] = useState<string | null>(null);

  const fetchOpsStatus = async () => {
    try {
      const res = await axios.get<OpsStatus>("/api/admin/recovery");
      setOpsStatus(res.data);
    } catch {
      // Recovery status is optional when workers/Redis are offline
    }
  };

  useEffect(() => {
    fetchOpsStatus();
  }, []);

  const handleRecovery = async () => {
    try {
      setOpsLoading(true);
      setOpsError(null);
      setOpsMessage(null);
      const res = await axios.post<{
        recoveredBookings: number;
        replayedOutbox: number;
      }>("/api/admin/recovery");
      setOpsMessage(
        `Recovered ${res.data.recoveredBookings} expired locks and replayed ${res.data.replayedOutbox} outbox events.`
      );
      await fetchOpsStatus();
    } catch {
      setOpsError("Failed to trigger recovery job.");
    } finally {
      setOpsLoading(false);
    }
  };

  const handleAiReindex = async () => {
    try {
      setOpsLoading(true);
      setOpsError(null);
      setOpsMessage(null);
      const res = await axios.post<{ message?: string }>("/api/admin/ai/reindex");
      setOpsMessage(res.data.message || "AI vector indexing job queued.");
    } catch {
      setOpsError("Failed to queue AI reindex job.");
    } finally {
      setOpsLoading(false);
    }
  };

  if (!data) {
    return (
      <div className="p-6 text-sm text-slate-500">
        No dashboard metrics available.
      </div>
    );
  }

  const {
    seatUtilization,
    totalUsers,
    totalBookings,
    totalRevenue,
    totalCinemas,
  } = data;

  const stats = [
    {
      label: "Total Users",
      value: totalUsers.toLocaleString("en-IN"),
      icon: Users,
      accent: "bg-blue-50 text-blue-600",
    },
    {
      label: "Total Bookings",
      value: totalBookings.toLocaleString("en-IN"),
      icon: CalendarCheck,
      accent: "bg-emerald-50 text-emerald-600",
    },
    {
      label: "Total Revenue",
      value: `₹${totalRevenue.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`,
      icon: IndianRupee,
      accent: "bg-rose-50 text-[#F84464]",
    },
    {
      label: "Total Cinemas",
      value: totalCinemas.toLocaleString("en-IN"),
      icon: Building2,
      accent: "bg-amber-50 text-amber-600",
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Dashboard Overview
          </h1>
          <p className="text-sm text-slate-500">
            Real-time ticketing volume, seat utilization, and background job health.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {stat.label}
                </span>
                <div className={`rounded-lg p-2 ${stat.accent}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900">
                {stat.value}
              </p>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Seat Utilization by Show
              </h2>
              <p className="text-xs text-slate-500">
                Percentage or count of occupied seats across active shows
              </p>
            </div>
          </div>
          {seatUtilization.length > 0 ? (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart
                data={seatUtilization}
                margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 12, fill: "#64748B" }}
                  axisLine={{ stroke: "#CBD5E1" }}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: "#64748B" }}
                  axisLine={{ stroke: "#CBD5E1" }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: "8px",
                    borderColor: "#E2E8F0",
                    fontSize: "12px",
                  }}
                />
                <Bar
                  dataKey="occupied"
                  fill="#F84464"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={48}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-[260px] items-center justify-center text-sm text-slate-400">
              No seat utilization data recorded yet.
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Activity className="h-4 w-4 text-[#F84464]" />
              <h2 className="text-base font-semibold text-slate-900">
                Operations & AI Sync
              </h2>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              BullMQ outbox relay, stale lock recovery, and pgvector embeddings.
            </p>

            {opsStatus ? (
              <div className="space-y-2.5 rounded-lg bg-slate-50 p-3.5 border border-slate-100 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Outbox Pending</span>
                  <span className="font-semibold text-slate-900">
                    {opsStatus.outbox.pending}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Outbox Failed</span>
                  <span
                    className={`font-semibold ${
                      opsStatus.outbox.failed > 0
                        ? "text-red-600"
                        : "text-slate-900"
                    }`}
                  >
                    {opsStatus.outbox.failed}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Outbox Published</span>
                  <span className="font-semibold text-emerald-700">
                    {opsStatus.outbox.published}
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-lg bg-slate-50 p-3.5 border border-slate-100 text-xs text-slate-500">
                Queue metrics will load when Redis is connected.
              </div>
            )}

            {opsMessage && (
              <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                {opsMessage}
              </p>
            )}
            {opsError && (
              <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                {opsError}
              </p>
            )}
          </div>

          <div className="mt-5 space-y-2.5">
            <button
              type="button"
              onClick={handleRecovery}
              disabled={opsLoading}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Run Outbox & Lock Recovery</span>
            </button>
            <button
              type="button"
              onClick={handleAiReindex}
              disabled={opsLoading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#F84464] px-4 py-2 text-xs font-semibold text-white hover:bg-[#e13756] disabled:opacity-50 transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Reindex AI Vectors</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
