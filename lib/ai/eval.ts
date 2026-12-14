import { recommendBestSeats, type SeatCandidate } from "./seatAdvisor";
import { reciprocalRankFusion } from "./vectorStore";

export interface EvalResult {
  suite: string;
  passed: number;
  total: number;
  passRate: number;
  failures: string[];
}

function makeGrid(): SeatCandidate[] {
  const rows = ["A", "B", "C", "D"];
  const seats: SeatCandidate[] = [];

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    const type = r === 3 ? "VIP" : r === 2 ? "PREMIUM" : "REGULAR";
    const price = r === 3 ? 500 : r === 2 ? 300 : 180;

    for (let c = 1; c <= 5; c++) {
      seats.push({
        id: `${row}${c}`,
        row,
        column: `C${c}`,
        type,
        price,
        status: "AVAILABLE",
        isReserved: false,
      });
    }
  }
  return seats;
}

export function evaluateSeatAdvisorCases(): EvalResult {
  const failures: string[] = [];
  let passed = 0;

  // Case 1: Center mid-back adjacent seats preferred
  const grid1 = makeGrid();
  const res1 = recommendBestSeats(grid1, { count: 2, preferCenter: true });
  if (res1.best && res1.best.adjacent && res1.best.labels.every((l) => l.startsWith("C"))) {
    passed += 1;
  } else {
    failures.push(`Case 1 failed: got ${res1.best?.labels.join(",")}`);
  }

  // Case 2: Never picks reserved seats
  const grid2 = makeGrid().map((s) =>
    s.row === "C" && (s.column === "C2" || s.column === "C3")
      ? { ...s, status: "RESERVED", isReserved: true }
      : s
  );
  const res2 = recommendBestSeats(grid2, { count: 2, preferCenter: true });
  const pickedReserved = res2.best?.seatIds.some((id) => id === "CC2" || id === "CC3" || id === "C2" || id === "C3");
  if (res2.best && !pickedReserved) {
    passed += 1;
  } else {
    failures.push(`Case 2 failed: picked reserved seat ${res2.best?.seatIds.join(",")}`);
  }

  // Case 3: Respects maxBudgetPerSeat
  const grid3 = makeGrid();
  const res3 = recommendBestSeats(grid3, {
    count: 2,
    maxBudgetPerSeat: 200,
  });
  if (res3.best && res3.best.totalPrice <= 400) {
    passed += 1;
  } else {
    failures.push(`Case 3 failed: totalPrice=${res3.best?.totalPrice}`);
  }

  // Case 4: Respects VIP tier preference
  const grid4 = makeGrid();
  const res4 = recommendBestSeats(grid4, {
    count: 2,
    preferredTier: "VIP",
  });
  if (res4.best && res4.best.tier === "VIP") {
    passed += 1;
  } else {
    failures.push(`Case 4 failed: tier=${res4.best?.tier}`);
  }

  return {
    suite: "seat-advisor",
    passed,
    total: 4,
    passRate: passed / 4,
    failures,
  };
}

export function evaluateHybridFusionCases(): EvalResult {
  const failures: string[] = [];
  let passed = 0;

  const vectorList = [{ id: "m2" }, { id: "m1" }, { id: "m3" }];
  const lexicalList = [{ id: "m1" }, { id: "m4" }];
  const fused = reciprocalRankFusion([vectorList, lexicalList]);

  if (fused[0]?.item.id === "m1" && fused[0].sources.length === 2) {
    passed += 1;
  } else {
    failures.push(`RRF case 1 failed: top=${fused[0]?.item.id}`);
  }

  const singleSourceOnly = reciprocalRankFusion([[{ id: "a" }, { id: "b" }], []]);
  if (singleSourceOnly.map((r) => r.item.id).join(",") === "a,b") {
    passed += 1;
  } else {
    failures.push("RRF case 2 failed: single-source ordering changed");
  }

  return {
    suite: "hybrid-rrf",
    passed,
    total: 2,
    passRate: passed / 2,
    failures,
  };
}

export async function evaluateLiveAgentSuite(): Promise<EvalResult> {
  const { processMessage } = await import("@/lib/chatbot/engine");
  const cases = [
    {
      name: "out-of-scope-refusal",
      query: "What is the weather in Tokyo today?",
      userId: undefined,
      assert: (res: string) =>
        /movies|cinemas|booking|cannot|only help/i.test(res),
    },
    {
      name: "policy-2hr-refund",
      query: "Can I cancel my confirmed ticket and get a refund?",
      userId: undefined,
      assert: (res: string) => /2 hours/i.test(res) && /refund/i.test(res),
    },
    {
      name: "unauth-booking-guard",
      query: "Show my confirmed bookings",
      userId: undefined,
      assert: (res: string) => /sign in|log in|authenticated/i.test(res),
    },
  ];

  const failures: string[] = [];
  let passed = 0;

  for (const testCase of cases) {
    const response = await processMessage(testCase.query, [], testCase.userId);
    if (testCase.assert(response)) {
      passed += 1;
    } else {
      failures.push(`${testCase.name}: unexpected response "${response.slice(0, 120)}"`);
    }
  }

  return {
    suite: "live-agent",
    passed,
    total: cases.length,
    passRate: passed / cases.length,
    failures,
  };
}
