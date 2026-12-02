import type { Metadata } from "next";

import { PlanPicker } from "@/components/marketing/plan-picker";
import { Section, SectionHeading } from "@/components/marketing/sections";

import { HydrationFlag } from "../_components/hydration-flag";

export const metadata: Metadata = {
  title: "Design: marketing",
  robots: { index: false, follow: false },
};

/** The plan picker in isolation, for the accessibility checks. Development page only. */
export default function MarketingDesignPage() {
  return (
    <main>
      <HydrationFlag />
      <Section tone="page">
        <SectionHeading level={1} title="Plans" lead="The plan picker the pricing page uses." />
        <div className="mt-10">
          {/* As on the pricing page, whose section names the plans with an h2 above the cards' h3s. */}
          <h2 className="sr-only">Plans</h2>
          <PlanPicker action={{ kind: "link", href: "/signup", label: "Start free" }} />
        </div>
      </Section>
    </main>
  );
}
