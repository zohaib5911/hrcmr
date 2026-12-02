import { StructuredData } from "@/components/marketing/structured-data";
import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";

import { brand } from "@brand";

import { Faq } from "@/components/marketing/faq";
import { PlanPicker } from "@/components/marketing/plan-picker";
import { CtaBand, Hero, Section, SectionHeading } from "@/components/marketing/sections";
import { SIGN_UP } from "@/lib/marketing-nav";
import { PRICES, money } from "@/lib/plans";

export const metadata: Metadata = pageMetadata(
  "/pricing",
  "Pricing",
  `${brand.name} Basic from ${money(PRICES.basicMonthly)} a month, or Premium with everything for sponsor licence holders. No charge per employee.`,
);

const FAQ = [
  {
    question: "What is the difference between Basic and Premium?",
    answer:
      "Basic covers everyday HR: employee records, documents, leave, attendance, rota and right to work checks. Premium adds everything a sponsor licence holder needs: the sponsor dashboard and reminders, reporting duties with their deadlines, an audit-ready sponsor file, the job code checker, recruitment, policies, training and reports.",
  },
  {
    question: "Can I try it before I pay?",
    answer:
      "Yes. Create your account for free and look around. To add your team and keep records, choose a plan.",
  },
  {
    question: "Does the price depend on how many people I employ?",
    answer:
      "No. There is no charge per employee on either plan, so the price per person falls as you grow.",
  },
  {
    question: "How do the 1 year and 3 year plans renew?",
    answer:
      "You choose when you buy. Renew automatically and the plan carries on at the end of each term until you cancel. Or pay once: the plan runs for the term you paid for, and you can pay for the next term from your billing page in the last 60 days. The new term starts when the current one ends, so you never lose a day.",
  },
  {
    question: "Can I cancel?",
    answer:
      "Yes, from your billing page at any time. A plan that renews automatically stops renewing, and you keep full access until the end of the period you have paid for. Payments are not refunded.",
  },
  {
    question: "What happens when a plan ends?",
    answer:
      "Your account becomes read-only. You can still see and export everything. Choose a plan to start editing again.",
  },
  {
    question: "Do prices include VAT?",
    answer: "Prices are shown before any VAT that applies. The total is shown before you pay.",
  },
] as const;

export default function PricingPage() {
  return (
    <>
      <Hero
        eyebrow="Pricing"
        title="Simple plans. Every employee included."
        lead="Start free and look around. Choose Basic for everyday HR, or Premium when you hold a sponsor licence."
      />
      <Section tone="page" label="Plans" className="pt-0 md:pt-0">
        <PlanPicker action={{ kind: "link", href: SIGN_UP.href, label: SIGN_UP.label }} />
      </Section>
      <Section tone="raised" id="faq">
        <SectionHeading title="Questions about pricing" className="mb-10" />
        <Faq items={FAQ} />
        <StructuredData
          data={{
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: FAQ.map(({ question, answer }) => ({
              "@type": "Question",
              name: question,
              acceptedAnswer: { "@type": "Answer", text: answer },
            })),
          }}
        />
      </Section>
      <CtaBand
        title="Start free today"
        lead="Set up your company in two minutes. Choose a plan when you are ready."
        actions={[{ label: SIGN_UP.label, href: SIGN_UP.href }]}
      />
    </>
  );
}
