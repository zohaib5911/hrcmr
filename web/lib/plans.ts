/**
 * The plans we sell, as people see them (owner decision 2026-12-02). Display only: Stripe charges the
 * price behind each plan's STRIPE_PRICE_* (api/app/modules/billing/plans.py). Change a price here,
 * in that file and in Stripe together.
 *
 * Every feature listed must exist in the product today. Nothing here is a promise of later work.
 */

export type PlanKey =
  | "basic_monthly"
  | "premium_monthly"
  | "premium_1y"
  | "premium_1y_once"
  | "premium_3y"
  | "premium_3y_once";

export type Term = "monthly" | "1y" | "3y";
export type Renewal = "auto" | "manual";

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

export function premiumPlan(term: Term, renewal: Renewal): PlanKey {
  if (term === "monthly") return "premium_monthly";
  const base = term === "1y" ? "premium_1y" : "premium_3y";
  return renewal === "manual" ? `${base}_once` : base;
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
  renews: boolean;
}

export const PLAN_INFO: Record<PlanKey, PlanInfo> = {
  basic_monthly: {
    name: "Basic",
    tier: "basic",
    price: PRICES.basicMonthly,
    cadence: "a month",
    renews: true,
  },
  premium_monthly: {
    name: "Premium",
    tier: "premium",
    price: PRICES.premiumMonthly,
    cadence: "a month",
    renews: true,
  },
  premium_1y: {
    name: "Premium, 1 year",
    tier: "premium",
    price: PRICES.premium1y,
    cadence: "a year",
    renews: true,
  },
  premium_1y_once: {
    name: "Premium, 1 year",
    tier: "premium",
    price: PRICES.premium1y,
    cadence: "for 1 year",
    renews: false,
  },
  premium_3y: {
    name: "Premium, 3 years",
    tier: "premium",
    price: PRICES.premium3y,
    cadence: "every 3 years",
    renews: true,
  },
  premium_3y_once: {
    name: "Premium, 3 years",
    tier: "premium",
    price: PRICES.premium3y,
    cadence: "for 3 years",
    renews: false,
  },
};

/** The full name, with how it renews, for admin lists: "Premium, 1 year (paid once)". */
export function planLabel(key: string): string {
  if (!isPlanKey(key)) return key === "free" ? "Free" : key;
  const info = PLAN_INFO[key];
  return info.renews || info.tier === "basic" ? info.name : `${info.name} (paid once)`;
}

export function isPlanKey(value: string | null | undefined): value is PlanKey {
  return value != null && value in PLAN_INFO;
}

export interface Feature {
  label: string;
  basic: boolean;
}

/** In order: what both tiers have, then what only Premium adds. */
export const FEATURES: readonly Feature[] = [
  { label: "Unlimited employees", basic: true },
  { label: "Employee records, documents and an organisation chart", basic: true },
  { label: "Leave and absence, with UK bank holidays", basic: true },
  { label: "Clock in and out, and attendance", basic: true },
  { label: "Rota and shift planning", basic: true },
  { label: "Right to work checks with expiry reminders", basic: true },
  { label: "Sensitive details encrypted with AES-256", basic: true },
  { label: "Sponsor licence dashboard and reminders", basic: false },
  { label: "Reporting duties with Home Office deadlines", basic: false },
  { label: "Audit-ready sponsor file for a Home Office visit", basic: false },
  { label: "Job code (SOC) checker with salary thresholds", basic: false },
  { label: "Recruitment pipeline and your own careers page", basic: false },
  { label: "Policies with read-and-accept tracking", basic: false },
  { label: "Compliance training with certificates", basic: false },
  { label: "Reports", basic: false },
];
