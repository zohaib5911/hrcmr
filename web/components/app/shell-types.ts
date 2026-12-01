/** What the shell needs to know about the signed-in person. T3.4 fills these from `/auth/me`. */

import type { PlanKey } from "@/lib/plans";

export type PlanId = "free" | PlanKey;

/** The short name the shell shows: the tier, not the term. */
export const PLAN_LABELS: Record<PlanId, string> = {
  free: "Free",
  basic_monthly: "Basic",
  premium_monthly: "Premium",
  premium_1y: "Premium",
  premium_1y_once: "Premium",
  premium_3y: "Premium",
  premium_3y_once: "Premium",
};

export interface ShellCompany {
  id: string;
  name: string;
  plan: PlanId;
}

export interface ShellUser {
  name: string;
  email: string;
  /** "Company Admin", "People Manager" and so on. */
  role: string;
}

export interface ShellSession {
  user: ShellUser;
  company: ShellCompany;
  /** Every company this person can switch to, including the current one. */
  companies: readonly ShellCompany[];
}
