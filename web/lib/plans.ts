/**
 * The plans we sell, as people see them (owner decisions 2026-12-02 and 2026-12-03). Every plan renews
 * by itself until the customer cancels it; nothing is paid once. Display only: Stripe charges the
 * price behind each plan's STRIPE_PRICE_* (api/app/modules/billing/plans.py). Change a price here,
 * in that file and in Stripe together.
 *
 * Every feature listed must exist in the product today. Nothing here is a promise of later work.
 */

export type PlanKey = "basic_monthly" | "premium_monthly" | "premium_1y" | "premium_3y";

export type Term = "monthly" | "1y" | "3y";

/** Prices in pence, so sums never pick up floating-point pennies. */
export const PRICES = {
  basicMonthly: 1990,
  premiumMonthly: 2990,
  premium1y: 19990,
  premium3y: 54990,
} as const;

/** What the same time costs month by month on Premium: the honest "compare at" price. */
export const MONTHLY_EQUIVALENT = {
  "1y": PRICES.premiumMonthly * 12,
  "3y": PRICES.premiumMonthly * 36,
} as const;

/** The saving against paying monthly, rounded down so it is never overstated. */
export function savingPercent(term: "1y" | "3y"): number {
  const price = term === "1y" ? PRICES.premium1y : PRICES.premium3y;
  return Math.floor((1 - price / MONTHLY_EQUIVALENT[term]) * 100);
}

export function premiumPlan(term: Term): PlanKey {
  if (term === "monthly") return "premium_monthly";
  return term === "1y" ? "premium_1y" : "premium_3y";
}

const GBP = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const money = (pence: number): string => GBP.format(pence / 100);

export interface PlanInfo {
  name: string;
  tier: "basic" | "premium";
  price: number;
  cadence: string;
}

export const PLAN_INFO: Record<PlanKey, PlanInfo> = {
  basic_monthly: {
    name: "Basic",
    tier: "basic",
    price: PRICES.basicMonthly,
    cadence: "a month",
  },
  premium_monthly: {
    name: "Premium",
    tier: "premium",
    price: PRICES.premiumMonthly,
    cadence: "a month",
  },
  premium_1y: {
    name: "Premium, 1 year",
    tier: "premium",
    price: PRICES.premium1y,
    cadence: "a year",
  },
  premium_3y: {
    name: "Premium, 3 years",
    tier: "premium",
    price: PRICES.premium3y,
    cadence: "every 3 years",
  },
};

/** The full name for admin lists: "Premium, 1 year". */
export function planLabel(key: string): string {
  if (!isPlanKey(key)) return key === "free" ? "Free" : key;
  return PLAN_INFO[key].name;
}

export function isPlanKey(value: string | null | undefined): value is PlanKey {
  return value != null && value in PLAN_INFO;
}

/** What Basic includes. Premium includes all of it too. */
export const BASIC_FEATURES: readonly string[] = [
  "Employee records with documents and an organisation chart",
  "Leave and absence, with UK bank holidays worked out for you",
  "Clock in and out, timesheets and attendance",
  "Rota and shift planning",
  "Right to work checks with follow-up reminders",
  "Every bit of your data encrypted, and every change logged",
  "No charge per employee",
];

/** What Premium adds on top of Basic: everything a sponsor licence holder needs. */
export const PREMIUM_FEATURES: readonly string[] = [
  "Sponsor licence dashboard and reminders",
  "Reporting duties with their Home Office deadlines",
  "An audit-ready sponsor file for a Home Office visit",
  "Job code (SOC) checker with salary thresholds",
  "Recruitment pipeline and your own careers page",
  "Policies with read-and-accept tracking",
  "Compliance training with certificates",
  "Reports",
];
