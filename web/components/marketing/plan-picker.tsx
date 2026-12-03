"use client";

import { Check, Plus } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  BASIC_FEATURES,
  MONTHLY_EQUIVALENT,
  PREMIUM_FEATURES,
  PRICES,
  money,
  premiumPlan,
  savingPercent,
  type PlanKey,
  type Renewal,
  type Term,
} from "@/lib/plans";
import { cn } from "@/lib/utils";

/** What a plan card's button does: open sign-up (public site) or buy (billing page). */
export type PlanAction =
  | { kind: "link"; href: string; label: string }
  | { kind: "choose"; onChoose: (plan: PlanKey) => void; busy?: boolean; current?: PlanKey | null };

const TERMS = [
  { value: "monthly", label: "Monthly" },
  { value: "1y", label: "1 year" },
  { value: "3y", label: "3 years" },
] as const;

const RENEWALS = [
  { value: "auto", label: "Renew automatically" },
  { value: "manual", label: "Pay once, renew myself" },
] as const;

/**
 * Basic and Premium side by side. Premium can be paid monthly, for 1 year or for 3 years; the longer
 * terms show the saving against paying monthly and let the buyer choose how it renews.
 */
export function PlanPicker({ action }: { action: PlanAction }) {
  const [term, setTerm] = useState<Term>("1y");
  const [renewal, setRenewal] = useState<Renewal>("auto");
  const premium = premiumPlan(term, renewal);

  return (
    <div className="flex flex-col items-center gap-8">
      <SegmentedControl
        label="How often to pay for Premium"
        value={term}
        onValueChange={setTerm}
        segments={TERMS}
        className="flex w-full max-w-sm *:flex-1"
      />
      <ul className="grid w-full max-w-5xl items-stretch gap-6 md:grid-cols-2">
        <PlanCard
          name="Basic"
          blurb="Everyday HR for any team: people, leave, time, rotas and right to work."
          price={money(PRICES.basicMonthly)}
          cadence="a month"
          extra={
            // Keeps Basic's button level with Premium's while Premium shows its renewal choice.
            term === "monthly" ? null : <div aria-hidden className="h-8" />
          }
          features={BASIC_FEATURES}
          button={planButton(action, "basic_monthly", "Choose Basic")}
        />
        <PlanCard
          highlighted
          name="Premium"
          blurb="For sponsor licence holders: all of Basic, and every Home Office duty kept in order."
          price={money(
            term === "monthly"
              ? PRICES.premiumMonthly
              : term === "1y"
                ? PRICES.premium1y
                : PRICES.premium3y,
          )}
          cadence={term === "monthly" ? "a month" : term === "1y" ? "for 1 year" : "for 3 years"}
          compare={
            term === "monthly"
              ? null
              : {
                  was: money(MONTHLY_EQUIVALENT[term]),
                  note: `if paid monthly. Save ${savingPercent(term)}%`,
                }
          }
          extra={
            term === "monthly" ? null : (
              <SegmentedControl
                label="How the plan renews"
                size="sm"
                value={renewal}
                onValueChange={setRenewal}
                segments={RENEWALS}
                className="flex w-full *:flex-1"
              />
            )
          }
          lead="Everything in Basic, plus:"
          features={PREMIUM_FEATURES}
          plus
          button={planButton(action, premium, "Choose Premium")}
        />
      </ul>
      <p className="text-footnote text-label-secondary max-w-xl text-center">
        Prices are in pounds and shown before any VAT that applies. No charge per employee on either
        plan.
      </p>
    </div>
  );
}

function planButton(action: PlanAction, plan: PlanKey, label: string): ReactNode {
  if (action.kind === "link") {
    return (
      <Button asChild size="lg" variant={plan === "basic_monthly" ? "gray" : "filled"}>
        <Link href={action.href}>{action.label}</Link>
      </Button>
    );
  }
  const current = action.current === plan;
  return (
    <Button
      size="lg"
      variant={plan === "basic_monthly" ? "gray" : "filled"}
      disabled={action.busy || current}
      onClick={() => action.onChoose(plan)}
    >
      {current ? "Your plan" : label}
    </Button>
  );
}

function PlanCard({
  name,
  blurb,
  price,
  cadence,
  compare = null,
  extra = null,
  lead = null,
  features,
  plus = false,
  button,
  highlighted = false,
}: {
  name: string;
  blurb: string;
  price: string;
  cadence: string;
  compare?: { was: string; note: string } | null;
  extra?: ReactNode;
  lead?: string | null;
  features: readonly string[];
  plus?: boolean;
  button: ReactNode;
  highlighted?: boolean;
}) {
  return (
    <li
      className={cn(
        "rounded-sheet bg-elevated relative flex flex-col p-6 md:p-8",
        highlighted ? "border-accent shadow-e3 border-2" : "border-separator shadow-e1 border",
      )}
    >
      {highlighted ? (
        <span className="bg-accent text-on-accent rounded-pill text-footnote absolute -top-3 left-6 px-3 py-1 font-semibold">
          Most popular
        </span>
      ) : null}
      <h3 className="text-title-2 text-label">{name}</h3>
      <p className="text-body text-label-secondary mt-2">{blurb}</p>
      <p className="mt-6 flex flex-wrap items-baseline gap-x-2">
        <span
          key={price}
          className="text-section text-label swap-in font-bold tracking-tight tabular-nums"
        >
          {price}
        </span>
        <span className="text-body text-label-secondary">{cadence}</span>
      </p>
      <p className="text-callout text-label-secondary mt-1 min-h-6">
        {compare ? (
          <>
            <s className="tabular-nums">{compare.was}</s> {compare.note}
          </>
        ) : null}
      </p>
      {extra ? <div className="mt-4">{extra}</div> : null}
      <div className="mt-6 flex flex-col">{button}</div>
      {lead ? <p className="text-callout text-label mt-6 font-semibold">{lead}</p> : null}
      <ul
        className={cn("flex flex-1 flex-col gap-3", lead ? "mt-3" : "mt-6")}
        aria-label={`What ${name} includes`}
      >
        {features.map((feature) => (
          <li key={feature} className="text-callout text-label flex gap-3">
            <Icon
              icon={plus ? Plus : Check}
              className={cn("mt-0.5 shrink-0", plus ? "text-accent-text" : "text-success")}
            />
            <span>{feature}</span>
          </li>
        ))}
      </ul>
    </li>
  );
}
