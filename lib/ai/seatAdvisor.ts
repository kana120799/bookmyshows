import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { prisma } from "@/lib/prisma";

export interface SeatCandidate {
  id: string;
  row: string;
  column: string;
  type: "REGULAR" | "PREMIUM" | "VIP";
  price: number;
  status: string;
  isReserved: boolean;
}

export interface SeatAdvisorPrefs {
  count: number;
  maxBudgetPerSeat?: number;
  preferredTier?: "REGULAR" | "PREMIUM" | "VIP";
  preferCenter?: boolean;
}

export interface SeatRecommendation {
  seatIds: string[];
  labels: string[];
  totalPrice: number;
  tier: "REGULAR" | "PREMIUM" | "VIP" | "MIXED";
  adjacent: boolean;
  score: number;
  reasons: string[];
}

function parseColumnNumber(column: string): number {
  const match = column.match(/\d+/);
  return match ? Number(match[0]) : 0;
}

function resolveTier(
  seats: SeatCandidate[]
): "REGULAR" | "PREMIUM" | "VIP" | "MIXED" {
  const first = seats[0]?.type;
  return seats.every((s) => s.type === first) ? first : "MIXED";
}

function buildScore(
  group: SeatCandidate[],
  rowIndex: number,
  totalRows: number,
  rowLength: number,
  colPositions: number[],
  adjacent: boolean,
  prefs: SeatAdvisorPrefs
): { score: number; reasons: string[] } {
  let score = adjacent ? 30 : 0;
  const reasons: string[] = [];

  if (adjacent && group.length > 1) {
    reasons.push("Adjacent seats together");
  }

  const preferCenter = prefs.preferCenter !== false;
  const idealRow = Math.round(Math.max(totalRows - 1, 0) * 0.6);
  const rowDistance = Math.abs(rowIndex - idealRow);

  if (preferCenter) {
    score -= rowDistance * 10;
    if (rowDistance <= 1 && totalRows >= 3) {
      reasons.push("Optimal mid-back viewing row");
    }

    const avgCol =
      colPositions.reduce((sum, p) => sum + p, 0) / colPositions.length;
    const midCol = Math.max(rowLength - 1, 0) / 2;
    const centerDistance = Math.abs(avgCol - midCol);
    score -= centerDistance * 8;
    if (centerDistance <= 1.2) {
      reasons.push("Centered screen alignment");
    }
  }

  if (prefs.preferredTier) {
    const tierMatches = group.filter((s) => s.type === prefs.preferredTier).length;
    score += tierMatches * 15;
    if (tierMatches === group.length) {
      reasons.push(`Matches ${prefs.preferredTier} tier preference`);
    }
  }

  if (typeof prefs.maxBudgetPerSeat === "number") {
    const overBudget = group.filter(
      (s) => s.price > prefs.maxBudgetPerSeat!
    ).length;
    score -= overBudget * 50;
    if (overBudget === 0) {
      reasons.push(`Within Rs. ${prefs.maxBudgetPerSeat}/seat budget`);
    }
  }

  return { score: Math.round(score * 10) / 10, reasons };
}

export function recommendBestSeats(
  seats: SeatCandidate[],
  prefs: SeatAdvisorPrefs
): {
  best: SeatRecommendation | null;
  alternatives: SeatRecommendation[];
} {
  const count = Math.min(Math.max(Math.floor(prefs.count), 1), 3);
  const available = seats.filter(
    (s) => s.status === "AVAILABLE" && !s.isReserved
  );

  if (available.length < count) {
    return { best: null, alternatives: [] };
  }

  const allRows = Array.from(new Set(seats.map((s) => s.row))).sort((a, b) =>
    a.localeCompare(b)
  );
  const byRow = new Map<string, SeatCandidate[]>();

  for (const seat of available) {
    const rowSeats = byRow.get(seat.row) ?? [];
    rowSeats.push(seat);
    byRow.set(seat.row, rowSeats);
  }

  const candidates: SeatRecommendation[] = [];

  for (const [row, rowSeats] of byRow.entries()) {
    const fullRowCount = seats.filter((s) => s.row === row).length;
    const sorted = [...rowSeats].sort(
      (a, b) => parseColumnNumber(a.column) - parseColumnNumber(b.column)
    );
    const rowIdx = Math.max(allRows.indexOf(row), 0);

    for (let i = 0; i <= sorted.length - count; i++) {
      const window = sorted.slice(i, i + count);
      const colNums = window.map((s) => parseColumnNumber(s.column));
      const isContiguous = window.every(
        (_, idx) => idx === 0 || colNums[idx] - colNums[idx - 1] === 1
      );
      if (!isContiguous) continue;

      const { score, reasons } = buildScore(
        window,
        rowIdx,
        allRows.length,
        fullRowCount,
        colNums.map((n) => Math.max(n - 1, 0)),
        true,
        prefs
      );

      candidates.push({
        seatIds: window.map((s) => s.id),
        labels: window.map((s) => `${s.row}${s.column}`),
        totalPrice: window.reduce((sum, s) => sum + s.price, 0),
        tier: resolveTier(window),
        adjacent: true,
        score,
        reasons,
      });
    }
  }

  // Fallback when no single row has `count` adjacent seats.
  if (candidates.length === 0) {
    const rankedSingles = available
      .map((seat) => {
        const rowIdx = Math.max(allRows.indexOf(seat.row), 0);
        const fullRowCount = seats.filter((s) => s.row === seat.row).length;
        const colIdx = Math.max(parseColumnNumber(seat.column) - 1, 0);
        const { score } = buildScore(
          [seat],
          rowIdx,
          allRows.length,
          fullRowCount,
          [colIdx],
          false,
          prefs
        );
        return { seat, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, count);

    const picked = rankedSingles.map((r) => r.seat);
    candidates.push({
      seatIds: picked.map((s) => s.id),
      labels: picked.map((s) => `${s.row}${s.column}`),
      totalPrice: picked.reduce((sum, s) => sum + s.price, 0),
      tier: resolveTier(picked),
      adjacent: count === 1,
      score: rankedSingles.reduce((sum, r) => sum + r.score, 0) / count,
      reasons: ["Best available seats across rows"],
    });
  }

  const withinBudget =
    typeof prefs.maxBudgetPerSeat === "number"
      ? candidates.filter(
          (c) => c.totalPrice <= prefs.maxBudgetPerSeat! * count
        )
      : candidates;

  const pool = withinBudget.length > 0 ? withinBudget : candidates;
  const sorted = [...pool].sort((a, b) => b.score - a.score);

  return {
    best: sorted[0] ?? null,
    alternatives: sorted.slice(1, 3),
  };
}

async function generateExplanation(
  recommendation: SeatRecommendation
): Promise<string> {
  const fallback = `Recommended ${recommendation.labels.join(", ")} (${recommendation.tier}, Rs. ${recommendation.totalPrice}): ${recommendation.reasons.join("; ") || "best available match"}.`;

  if (!process.env.GOOGLE_AI_KEY || process.env.NODE_ENV === "test") {
    return fallback;
  }

  try {
    const model = new ChatGoogleGenerativeAI({
      model: "gemini-2.0-flash",
      apiKey: process.env.GOOGLE_AI_KEY,
      maxOutputTokens: 120,
      temperature: 0.2,
    });

    const res = await model.invoke(
      `Summarize why these cinema seats are a great pick in 1 concise sentence without changing any seat labels or prices.\nSeats: ${recommendation.labels.join(", ")}\nTier: ${recommendation.tier}\nTotal: Rs. ${recommendation.totalPrice}\nReasons: ${recommendation.reasons.join(", ")}`
    );

    const text =
      typeof res.content === "string" ? res.content.trim() : fallback;
    return text || fallback;
  } catch {
    return fallback;
  }
}

export async function adviseShowSeats(
  showId: string,
  prefs: SeatAdvisorPrefs
) {
  const seats = await prisma.showSeat.findMany({
    where: { showId },
    select: {
      id: true,
      row: true,
      column: true,
      type: true,
      price: true,
      status: true,
      isReserved: true,
    },
  });

  const { best, alternatives } = recommendBestSeats(
    seats as SeatCandidate[],
    prefs
  );

  if (!best) {
    return {
      recommendation: null,
      alternatives: [],
      explanation: "Not enough available seats remain for this show.",
    };
  }

  const explanation = await generateExplanation(best);
  return {
    recommendation: best,
    alternatives,
    explanation,
  };
}
