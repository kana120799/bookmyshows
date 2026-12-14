
import { useState, useEffect } from "react";
import { CheckCircle, XCircle } from "lucide-react";
import axios from "axios";
import { toast } from "sonner";
import { useRouter } from "next/navigation";

interface Booking {
  id: string;
  show: {
    cinemaHall: {
      name: string;
    };
    startTime: string; // Added startTime
  };
  seats: {
    showSeat: {
      column: string;
    };
  }[];
  payment?: {
    amount: number;
  };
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
  const itemsPerPage = 5;
  const [totalPages, setTotalPages] = useState<number>(1);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    // Show confirmed first, then canceled
    const confirmedAndCanceled = initialBookings
      .filter(b => b.status === "CONFIRMED" || b.status === "CANCELED")
      .sort((a, b) => new Date(b.show.startTime).getTime() - new Date(a.show.startTime).getTime());

    setFilteredBookings(confirmedAndCanceled);
    setTotalPages(Math.ceil(confirmedAndCanceled.length / itemsPerPage));
  }, [initialBookings]);

  const handleCancelBooking = async (bookingId: string) => {
    if (!confirm("Are you sure you want to cancel this booking? This action cannot be undone.")) return;

    setProcessingId(bookingId);
    try {
      const response = await axios.post("/api/booking/cancel", { bookingId });
      if (response.status === 200) {
        toast.success("Booking canceled successfully. Refund initiated.");
        // Optimistically update UI
        setFilteredBookings(prev => prev.map(b => b.id === bookingId ? { ...b, status: "CANCELED" } : b));
        router.refresh();
      }
    } catch (error) {
      console.error("Cancellation failed:", error);
      const errMsg = axios.isAxiosError(error)
        ? error.response?.data?.error
        : undefined;
      toast.error(errMsg || "Failed to cancel booking");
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

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
        <h2 className="text-2xl font-bold mb-6 text-slate-900 dark:text-white tracking-tight">
          My Bookings
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <th className="py-3 px-4 text-left font-semibold rounded-tl-lg">
                  Booking ID
                </th>
                <th className="py-3 px-4 text-left font-semibold">Show Time</th>
                <th className="py-3 px-4 text-left font-semibold">
                  Cinema Hall
                </th>
                <th className="py-3 px-4 text-left font-semibold">Seats</th>
                <th className="py-3 px-4 text-left font-semibold">
                  Total Amount
                </th>
                <th className="py-3 px-4 text-left font-semibold">Status</th>
                <th className="py-3 px-4 text-left font-semibold rounded-tr-lg">
                  Action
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
                    <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300 font-mono text-xs">
                      {booking.id.slice(0, 8)}...
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300">
                      {new Date(booking.show.startTime).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300">
                      {booking.show.cinemaHall.name}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300">
                      {booking.seats
                        .map((seat) => seat.showSeat.column)
                        .join(", ")}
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
                      {booking.status === "CONFIRMED" && (
                        <button
                          onClick={() => handleCancelBooking(booking.id)}
                          disabled={processingId === booking.id}
                          className="bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 rounded-lg text-xs font-medium transition-colors disabled:bg-slate-400"
                        >
                          {processingId === booking.id
                            ? "Processing..."
                            : "Cancel"}
                        </button>
                      )}
                      {booking.status === "CANCELED" && (
                        <span className="text-slate-500 text-xs">Refunded</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={7}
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

