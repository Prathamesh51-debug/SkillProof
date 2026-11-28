export interface CheckCase {
  name: string;
  input: unknown;
  expected: unknown;
}
export interface Task {
  id: string;
  title: string;
  goal: string;
  signature: string;
  starter: string;
  reference: string;
  cases: CheckCase[];
  hints: string[];
}
export interface Project {
  id: string;
  title: string;
  category: string;
  minutes: string;
  description: string;
  concept: string;
  original: string;
  prediction: {
    question: string;
    options: string[];
    answer: string;
    explanation: string;
  };
  tasks: [Task, Task, Task];
}

// Authored fixtures, not AI-generated questions. Prices are integer cents.
export const projects: Project[] = [
  {
    id: "cart",
    title: "The shopping cart",
    category: "Numbers & collections",
    minutes: "20–30 min",
    description:
      "A working checkout can still hide a pricing bug. Trace quantities, rounding and the rules behind a total.",
    concept: "Aggregation, per-item rounding, boundary conditions",
    original:
      "function total(items) {\n  return items.reduce((sum, item) => sum + item.priceCents, 0);\n}\n\n// total([{ priceCents: 500, qty: 3 }])",
    prediction: {
      question:
        "What does the original total function return for [{ priceCents: 500, qty: 3 }]? Predict the actual code, not the intended total.",
      options: ["500", "1500", "0", "An error"],
      answer: "500",
      explanation:
        "It adds the price once and never reads qty. A quantity of three still returns 500.",
    },
    tasks: [
      {
        id: "cart-practice",
        title: "Repair the line totals",
        goal: "Return the total in integer cents. Each item has priceCents, qty and eligible. Apply discountPercent only to eligible items: round each discounted line (price × quantity × (1 − percent/100)) with Math.round, then sum. An empty cart returns 0. Inputs are valid nonnegative integers; discountPercent is 0–100.",
        signature: "solve({ items, discountPercent }) → number",
        starter:
          "function solve(input) {\n  // Apply quantity and eligible discounts.\n  return input.items.reduce((sum, item) => sum + item.priceCents, 0);\n}",
        reference:
          "function solve(input) { return input.items.reduce((sum, item) => sum + Math.round(item.priceCents * item.qty * (item.eligible ? 1 - input.discountPercent / 100 : 1)), 0); }",
        cases: [
          {
            name: "Quantity counts",
            input: {
              items: [{ priceCents: 500, qty: 3, eligible: false }],
              discountPercent: 10,
            },
            expected: 1500,
          },
          {
            name: "Eligible line gets a discount",
            input: {
              items: [{ priceCents: 1000, qty: 2, eligible: true }],
              discountPercent: 25,
            },
            expected: 1500,
          },
          {
            name: "Mixed eligibility",
            input: {
              items: [
                { priceCents: 400, qty: 2, eligible: true },
                { priceCents: 200, qty: 1, eligible: false },
              ],
              discountPercent: 50,
            },
            expected: 600,
          },
          {
            name: "Round each line",
            input: {
              items: [
                { priceCents: 101, qty: 1, eligible: true },
                { priceCents: 101, qty: 1, eligible: true },
              ],
              discountPercent: 50,
            },
            expected: 102,
          },
          {
            name: "Empty cart",
            input: { items: [], discountPercent: 20 },
            expected: 0,
          },
          {
            name: "Full discount leaves ineligible items",
            input: {
              items: [
                { priceCents: 300, qty: 2, eligible: true },
                { priceCents: 90, qty: 1, eligible: false },
              ],
              discountPercent: 100,
            },
            expected: 90,
          },
        ],
        hints: [
          "Trace what happens to an item with qty = 3. Which property does the existing reducer ignore?",
          "Calculate a complete line total first. Only eligible lines use the discount factor.",
          "Rounding two lines separately can differ from rounding their combined total. Put Math.round inside the reducer.",
        ],
      },
      {
        id: "cart-transfer",
        title: "A different coupon rule",
        goal: "Return the final subtotal in cents. If subtotalCents is at least minimumCents, subtract couponCents; otherwise leave it unchanged. A coupon must never make the result negative. Inputs are nonnegative integer cents.",
        signature:
          "solve({ subtotalCents, minimumCents, couponCents }) → number",
        starter:
          "function solve(input) {\n  // Implement the coupon rule.\n  return input.subtotalCents;\n}",
        reference:
          "function solve(i) { return i.subtotalCents >= i.minimumCents ? Math.max(0, i.subtotalCents - i.couponCents) : i.subtotalCents; }",
        cases: [
          {
            name: "Below minimum",
            input: { subtotalCents: 999, minimumCents: 1000, couponCents: 200 },
            expected: 999,
          },
          {
            name: "Exactly at minimum",
            input: {
              subtotalCents: 1000,
              minimumCents: 1000,
              couponCents: 200,
            },
            expected: 800,
          },
          {
            name: "Above minimum",
            input: {
              subtotalCents: 1500,
              minimumCents: 1000,
              couponCents: 200,
            },
            expected: 1300,
          },
          {
            name: "Coupon exceeds subtotal",
            input: { subtotalCents: 100, minimumCents: 100, couponCents: 500 },
            expected: 0,
          },
          {
            name: "Zero coupon",
            input: { subtotalCents: 100, minimumCents: 0, couponCents: 0 },
            expected: 100,
          },
          {
            name: "Empty subtotal",
            input: { subtotalCents: 0, minimumCents: 0, couponCents: 50 },
            expected: 0,
          },
        ],
        hints: [],
      },
      {
        id: "cart-retention",
        title: "Shipping without surprises",
        goal: "Return subtotalCents plus shippingCents, except shipping is free when subtotalCents is at least freeFromCents. An empty subtotal (0) always returns 0. Inputs are nonnegative integer cents.",
        signature:
          "solve({ subtotalCents, shippingCents, freeFromCents }) → number",
        starter: "function solve(input) {\n  return input.subtotalCents;\n}",
        reference:
          "function solve(i) { return i.subtotalCents === 0 ? 0 : i.subtotalCents + (i.subtotalCents >= i.freeFromCents ? 0 : i.shippingCents); }",
        cases: [
          {
            name: "Below free threshold",
            input: {
              subtotalCents: 999,
              shippingCents: 100,
              freeFromCents: 1000,
            },
            expected: 1099,
          },
          {
            name: "At free threshold",
            input: {
              subtotalCents: 1000,
              shippingCents: 100,
              freeFromCents: 1000,
            },
            expected: 1000,
          },
          {
            name: "Above free threshold",
            input: {
              subtotalCents: 1500,
              shippingCents: 100,
              freeFromCents: 1000,
            },
            expected: 1500,
          },
          {
            name: "Empty cart",
            input: {
              subtotalCents: 0,
              shippingCents: 100,
              freeFromCents: 1000,
            },
            expected: 0,
          },
          {
            name: "Zero threshold",
            input: { subtotalCents: 10, shippingCents: 100, freeFromCents: 0 },
            expected: 10,
          },
          {
            name: "No shipping cost",
            input: { subtotalCents: 10, shippingCents: 0, freeFromCents: 1000 },
            expected: 10,
          },
        ],
        hints: [],
      },
    ],
  },
  {
    id: "booking",
    title: "The room scheduler",
    category: "Logic & boundaries",
    minutes: "20–30 min",
    description:
      "Back-to-back meetings should fit. Learn how a tiny comparison changes the meaning of an overlap.",
    concept: "Intervals, predicates, half-open boundaries",
    original:
      "function conflicts(a, b) {\n  return a.start <= b.end && a.end >= b.start;\n}\n\n// conflicts({ start: 9, end: 10 }, { start: 10, end: 11 })",
    prediction: {
      question:
        "What does the original conflicts function return for meetings [9,10] and [10,11]?",
      options: ["true", "false", "10", "An error"],
      answer: "true",
      explanation:
        "The inclusive comparisons treat touching endpoints as an overlap. The new tasks use half-open intervals instead.",
    },
    tasks: [
      {
        id: "booking-practice",
        title: "Let back-to-back meetings fit",
        goal: "Return true when any existing booking overlaps request. Intervals are half-open [start,end): touching endpoints do not overlap. All intervals have start < end and use integer minutes. Ignore room IDs for this task.",
        signature: "solve({ bookings, request }) → boolean",
        starter:
          "function solve(input) {\n  return input.bookings.some(b =>\n    b.start <= input.request.end && b.end >= input.request.start\n  );\n}",
        reference:
          "function solve(i) { return i.bookings.some(b => b.start < i.request.end && b.end > i.request.start); }",
        cases: [
          {
            name: "Touching end",
            input: {
              bookings: [{ start: 9, end: 10 }],
              request: { start: 10, end: 11 },
            },
            expected: false,
          },
          {
            name: "Actual overlap",
            input: {
              bookings: [{ start: 9, end: 11 }],
              request: { start: 10, end: 12 },
            },
            expected: true,
          },
          {
            name: "Empty schedule",
            input: { bookings: [], request: { start: 9, end: 10 } },
            expected: false,
          },
          {
            name: "Touching start",
            input: {
              bookings: [{ start: 10, end: 11 }],
              request: { start: 9, end: 10 },
            },
            expected: false,
          },
          {
            name: "Contained interval",
            input: {
              bookings: [{ start: 8, end: 12 }],
              request: { start: 9, end: 10 },
            },
            expected: true,
          },
          {
            name: "Later conflict",
            input: {
              bookings: [
                { start: 1, end: 2 },
                { start: 9, end: 11 },
              ],
              request: { start: 10, end: 12 },
            },
            expected: true,
          },
        ],
        hints: [
          "Trace two meetings that touch at exactly 10. Should a shared endpoint count?",
          "Two half-open intervals overlap when one starts before the other ends, and ends after the other starts.",
          "Look carefully at the equality parts of both comparisons.",
        ],
      },
      {
        id: "booking-transfer",
        title: "Count conflicts in the right room",
        goal: "Return the number of bookings that both match request.room and overlap request. Use half-open intervals. Each booking and request has room, start and end. All intervals are valid.",
        signature: "solve({ bookings, request }) → number",
        starter: "function solve(input) {\n  return 0;\n}",
        reference:
          "function solve(i) { return i.bookings.filter(b => b.room === i.request.room && b.start < i.request.end && b.end > i.request.start).length; }",
        cases: [
          {
            name: "Other room does not count",
            input: {
              bookings: [{ room: "A", start: 9, end: 11 }],
              request: { room: "B", start: 10, end: 12 },
            },
            expected: 0,
          },
          {
            name: "Same room conflict",
            input: {
              bookings: [{ room: "A", start: 9, end: 11 }],
              request: { room: "A", start: 10, end: 12 },
            },
            expected: 1,
          },
          {
            name: "Touching is allowed",
            input: {
              bookings: [{ room: "A", start: 9, end: 10 }],
              request: { room: "A", start: 10, end: 12 },
            },
            expected: 0,
          },
          {
            name: "Multiple conflicts",
            input: {
              bookings: [
                { room: "A", start: 8, end: 10 },
                { room: "A", start: 10, end: 12 },
                { room: "B", start: 8, end: 12 },
              ],
              request: { room: "A", start: 9, end: 11 },
            },
            expected: 2,
          },
          {
            name: "No bookings",
            input: { bookings: [], request: { room: "A", start: 1, end: 2 } },
            expected: 0,
          },
        ],
        hints: [],
      },
      {
        id: "booking-retention",
        title: "Check opening hours too",
        goal: "Return true if request is wholly within opening [start,end] and does not overlap any booking. Touching a booking endpoint is allowed. Request and bookings use half-open intervals, and all intervals have start < end. Room IDs are not used.",
        signature: "solve({ opening, bookings, request }) → boolean",
        starter: "function solve(input) {\n  return false;\n}",
        reference:
          "function solve(i) { return i.request.start >= i.opening.start && i.request.end <= i.opening.end && !i.bookings.some(b => b.start < i.request.end && b.end > i.request.start); }",
        cases: [
          {
            name: "Within hours",
            input: {
              opening: { start: 9, end: 17 },
              bookings: [],
              request: { start: 10, end: 11 },
            },
            expected: true,
          },
          {
            name: "Too early",
            input: {
              opening: { start: 9, end: 17 },
              bookings: [],
              request: { start: 8, end: 10 },
            },
            expected: false,
          },
          {
            name: "Too late",
            input: {
              opening: { start: 9, end: 17 },
              bookings: [],
              request: { start: 16, end: 18 },
            },
            expected: false,
          },
          {
            name: "Exact opening boundaries",
            input: {
              opening: { start: 9, end: 17 },
              bookings: [],
              request: { start: 9, end: 17 },
            },
            expected: true,
          },
          {
            name: "Touches another booking",
            input: {
              opening: { start: 9, end: 17 },
              bookings: [{ start: 9, end: 10 }],
              request: { start: 10, end: 11 },
            },
            expected: true,
          },
          {
            name: "Conflicts despite hours",
            input: {
              opening: { start: 9, end: 17 },
              bookings: [{ start: 10, end: 12 }],
              request: { start: 11, end: 13 },
            },
            expected: false,
          },
        ],
        hints: [],
      },
    ],
  },
  {
    id: "analytics",
    title: "The orders dashboard",
    category: "Data & filtering",
    minutes: "20–30 min",
    description:
      "A convincing dashboard can count the wrong records. Separate business rules from a plausible-looking number.",
    concept: "Filtering, grouping, empty data",
    original:
      "function revenue(orders) {\n  return orders.reduce((sum, order) => sum + order.cents, 0);\n}\n\n// revenue([{ status: 'paid', cents: 600 },\n//          { status: 'cancelled', cents: 400 }])",
    prediction: {
      question:
        "What does the original revenue function return for one paid order of 600 and one cancelled order of 400?",
      options: ["600", "1000", "400", "0"],
      answer: "1000",
      explanation:
        "It sums all records, including cancelled orders. The function does not inspect status.",
    },
    tasks: [
      {
        id: "analytics-practice",
        title: "Count paid revenue only",
        goal: "Return total cents from orders whose status is exactly 'paid'. Ignore pending and cancelled orders. Empty input returns 0. Amounts are nonnegative integers.",
        signature: "solve({ orders }) → number",
        starter:
          "function solve(input) {\n  return input.orders.reduce((sum, order) => sum + order.cents, 0);\n}",
        reference:
          "function solve(i) { return i.orders.filter(o => o.status === 'paid').reduce((s,o) => s + o.cents, 0); }",
        cases: [
          {
            name: "Exclude cancelled",
            input: {
              orders: [
                { status: "paid", cents: 600 },
                { status: "cancelled", cents: 400 },
              ],
            },
            expected: 600,
          },
          {
            name: "Exclude pending",
            input: { orders: [{ status: "pending", cents: 900 }] },
            expected: 0,
          },
          {
            name: "Multiple paid",
            input: {
              orders: [
                { status: "paid", cents: 100 },
                { status: "paid", cents: 200 },
              ],
            },
            expected: 300,
          },
          { name: "Empty input", input: { orders: [] }, expected: 0 },
          {
            name: "Zero amount",
            input: { orders: [{ status: "paid", cents: 0 }] },
            expected: 0,
          },
          {
            name: "Mixed statuses",
            input: {
              orders: [
                { status: "paid", cents: 100 },
                { status: "pending", cents: 500 },
                { status: "paid", cents: 50 },
                { status: "cancelled", cents: 900 },
              ],
            },
            expected: 150,
          },
        ],
        hints: [
          "Does every record represent money that was actually paid?",
          "Choose the paid records before aggregating their cents.",
          "Your initial sum should still be zero when no orders qualify.",
        ],
      },
      {
        id: "analytics-transfer",
        title: "Group paid revenue by category",
        goal: "Return an object mapping each category to its total paid cents. Exclude pending/cancelled orders. Include categories with paid zero-value orders. Category names are lowercase letters. Empty input returns {}.",
        signature: "solve({ orders }) → object",
        starter: "function solve(input) {\n  return {};\n}",
        reference:
          "function solve(i) { const result = {}; for(const o of i.orders) if(o.status === 'paid') result[o.category] = (Object.hasOwn(result, o.category) ? result[o.category] : 0) + o.cents; return result; }",
        cases: [
          {
            name: "One category",
            input: {
              orders: [{ status: "paid", category: "books", cents: 100 }],
            },
            expected: { books: 100 },
          },
          {
            name: "Repeated category",
            input: {
              orders: [
                { status: "paid", category: "books", cents: 100 },
                { status: "paid", category: "books", cents: 50 },
              ],
            },
            expected: { books: 150 },
          },
          {
            name: "Multiple categories",
            input: {
              orders: [
                { status: "paid", category: "books", cents: 100 },
                { status: "paid", category: "toys", cents: 50 },
              ],
            },
            expected: { books: 100, toys: 50 },
          },
          {
            name: "Cancelled category excluded",
            input: {
              orders: [{ status: "cancelled", category: "books", cents: 100 }],
            },
            expected: {},
          },
          {
            name: "Zero-value paid category",
            input: { orders: [{ status: "paid", category: "toys", cents: 0 }] },
            expected: { toys: 0 },
          },
          { name: "Empty input", input: { orders: [] }, expected: {} },
        ],
        hints: [],
      },
      {
        id: "analytics-retention",
        title: "Average approved ratings",
        goal: "Return the arithmetic mean of score for records whose approved is true. Do not round. If no records qualify, return null. Scores are integer 1–5.",
        signature: "solve({ ratings }) → number | null",
        starter: "function solve(input) {\n  return null;\n}",
        reference:
          "function solve(i) { const r = i.ratings.filter(x => x.approved === true); return r.length ? r.reduce((s,x) => s+x.score,0) / r.length : null; }",
        cases: [
          {
            name: "One approved score",
            input: { ratings: [{ approved: true, score: 4 }] },
            expected: 4,
          },
          {
            name: "Ignore unapproved",
            input: {
              ratings: [
                { approved: true, score: 5 },
                { approved: false, score: 1 },
              ],
            },
            expected: 5,
          },
          {
            name: "Fractional mean",
            input: {
              ratings: [
                { approved: true, score: 4 },
                { approved: true, score: 5 },
              ],
            },
            expected: 4.5,
          },
          {
            name: "No approved ratings",
            input: { ratings: [{ approved: false, score: 3 }] },
            expected: null,
          },
          { name: "Empty input", input: { ratings: [] }, expected: null },
          {
            name: "Mixed ratings",
            input: {
              ratings: [
                { approved: true, score: 1 },
                { approved: true, score: 3 },
                { approved: true, score: 5 },
                { approved: false, score: 5 },
              ],
            },
            expected: 3,
          },
        ],
        hints: [],
      },
    ],
  },
];

export function projectById(id: string): Project {
  const p = projects.find((p) => p.id === id);
  if (!p) throw new Error("Unknown project.");
  return p;
}
