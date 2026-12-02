import { StructuredData } from "@/components/marketing/structured-data";
import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import {
  BadgeCheck,
  Briefcase,
  Building2,
  Calculator,
  CalendarDays,
  ClipboardList,
  Clock,
  FileSearch,
  FileText,
  KeyRound,
  Lock,
  ScrollText,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import Link from "next/link";

import { brand } from "@brand";

import { Faq } from "@/components/marketing/faq";
import { HeroShot } from "@/components/marketing/hero-shot";
import { PreviewList } from "@/components/marketing/preview-list";
import { ReminderPreview } from "@/components/marketing/reminder-preview";
import {
  Band,
  CtaBand,
  FeatureGrid,
  Hero,
  Section,
  SectionHeading,
} from "@/components/marketing/sections";
import { Icon } from "@/components/ui/icon";
import { SIGN_UP } from "@/lib/marketing-nav";
import { PRICES, money } from "@/lib/plans";

export const metadata: Metadata = pageMetadata(
  "/",
  "HR and sponsor compliance software for UK employers",
  "Employee records, right to work checks, leave, rota and every sponsor licence duty in one secure system, with reminders before each deadline.",
);

const FAQ = [
  {
    question: "Do I need a sponsor licence to use it?",
    answer: `No. ${brand.name} works as a complete HR system for any UK employer on the Basic plan. If you sponsor workers, Premium adds the records, reminders and reporting a licence holder is expected to keep.`,
  },
  {
    question: "Does it give legal advice?",
    answer:
      "No. It keeps your records, tracks your dates and shows where each rule comes from and when it was last checked. For a decision that matters, take advice from an immigration solicitor or adviser.",
  },
  {
    question: "How is our data protected?",
    answer:
      "Every bit of your data is encrypted with the strongest encryption available anywhere in the world, the same standard banks and governments rely on: on its way to us, and again before it is stored. Every company's data is kept apart from every other's by the database itself, and every change is written to an audit trail you can read.",
  },
  {
    question: "Can I try it without paying?",
    answer:
      "Yes. Create your account for free and look around. Choose a plan when you are ready to add your team.",
  },
  {
    question: "How many employees can I add?",
    answer: "As many as your business needs. There is no charge per employee on either plan.",
  },
] as const;

const FEATURES = [
  {
    icon: ShieldCheck,
    title: "Sponsor licence compliance",
    body: "One dashboard for every sponsored worker: expiring visas, reporting duties with their Home Office deadlines, and missing records.",
  },
  {
    icon: BadgeCheck,
    title: "Right to work checks",
    body: "Record every check with its evidence, and get reminders at 90, 60 and 30 days before a follow-up check is due.",
  },
  {
    icon: Users,
    title: "Employee records",
    body: "One complete record per person, from offer letter to leaving date, with documents and an organisation chart.",
  },
  {
    icon: CalendarDays,
    title: "Leave and absence",
    body: "Requests, approvals and balances worked out for part-time staff, with UK bank holidays for your nation.",
  },
  {
    icon: Clock,
    title: "Time and rota",
    body: "Clock in from a phone, plan the week's shifts and publish them to the people working them.",
  },
  {
    icon: Briefcase,
    title: "Recruitment",
    body: "Post a role on your own careers page, move candidates through stages and check the salary rules before you offer.",
  },
] as const;

const STEPS = [
  {
    icon: Building2,
    title: "Create your company",
    body: "Sign up in two minutes. No card, no sales call.",
  },
  {
    icon: UserPlus,
    title: "Add your people",
    body: "Add employees, their documents and their right to work checks, or invite them to fill in their own details.",
  },
  {
    icon: ClipboardList,
    title: "Stay ahead of every date",
    body: "Your dashboard lists what is due next, and reminders arrive in good time.",
  },
] as const;

const SECURITY = [
  {
    icon: Lock,
    title: "Every bit encrypted",
    body: "Protected with the strongest encryption available in the world, from the moment it leaves your screen to the moment it is stored.",
  },
  {
    icon: ShieldCheck,
    title: "Every company kept apart",
    body: "The database itself stops one company's data from ever appearing in another's.",
  },
  {
    icon: ScrollText,
    title: "A full audit trail",
    body: "Every change is recorded with who made it and when, and you can read it.",
  },
  {
    icon: KeyRound,
    title: "Two-step sign-in",
    body: "Require an authenticator app for admins, or for everyone in your company.",
  },
] as const;

/** Short, true reasons to trust it (U6.1.8): each one links to where it is explained. */
const TRUST = [
  { icon: Lock, text: "World-class encryption", href: "/security" },
  { icon: ShieldCheck, text: "Every company's data kept apart", href: "/security" },
  { icon: Calculator, text: "Free employer tools", href: "/resources/tools" },
] as const;

function TrustRow() {
  return (
    <ul
      aria-label="Why employers trust it"
      className="flex flex-wrap justify-center gap-x-6 gap-y-3"
    >
      {TRUST.map((item) => (
        <li key={item.text}>
          <Link
            href={item.href}
            prefetch={false}
            className="text-callout text-label-secondary hover:text-label inline-flex items-center gap-2 underline-offset-2 hover:underline"
          >
            <Icon icon={item.icon} size={16} />
            {item.text}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Steps() {
  return (
    <ol className="mt-12 grid gap-6 md:grid-cols-3">
      {STEPS.map((step, index) => (
        <li
          key={step.title}
          className="bg-elevated border-separator shadow-e1 rounded-card card-glow reveal relative border p-6"
        >
          <span className="text-caption text-accent-text absolute top-6 right-6 font-semibold tracking-widest">
            STEP {index + 1}
          </span>
          <span className="icon-chip mb-4 inline-flex size-12 items-center justify-center rounded-2xl">
            <Icon icon={step.icon} size={24} />
          </span>
          <h3 className="text-title-3 text-label">{step.title}</h3>
          <p className="text-body text-label-secondary mt-2">{step.body}</p>
        </li>
      ))}
    </ol>
  );
}

function CompliancePreview() {
  return (
    <PreviewList
      caption="Sponsor licence, this week"
      rows={[
        {
          icon: FileSearch,
          title: "Job code checked: 2136",
          detail: "Salary meets the going rate",
          badge: "Meets rules",
          tone: "success",
        },
        {
          icon: FileText,
          title: "Change of working hours",
          detail: "Report on the sponsor system",
          badge: "4 working days left",
          tone: "warning",
        },
        {
          icon: ScrollText,
          title: "Sponsor file for an audit",
          detail: "Records and evidence together",
          badge: "Ready",
          tone: "info",
        },
      ]}
    />
  );
}

export default function HomePage() {
  return (
    <>
      <Hero
        eyebrow="HR software for UK employers"
        title="HR and sponsor compliance, finally in one place."
        highlight="in one place."
        lead={`${brand.name} keeps every employee record, right to work check and Home Office duty in one secure system, with reminders that arrive before the deadline, not after it.`}
        actions={[
          { label: SIGN_UP.label, href: SIGN_UP.href },
          { label: "See plans and prices", href: "/pricing", variant: "gray" },
        ]}
      >
        <TrustRow />
        <HeroShot className="mt-12 max-md:mt-10" />
      </Hero>

      <Section tone="raised" id="features">
        <SectionHeading
          eyebrow="Everything in one system"
          title="All the HR a growing team needs"
          highlight="growing team"
          lead="From the first offer letter to the last day, with the sponsor duties built in rather than bolted on."
        />
        <FeatureGrid features={FEATURES} className="mt-12" />
      </Section>

      <Section tone="page" id="how-it-works">
        <SectionHeading
          eyebrow="How it works"
          title="Up and running this afternoon"
          lead="No implementation project and no consultants. Three steps and your records are in order."
        />
        <Steps />
      </Section>

      <Band
        tone="raised"
        eyebrow="Never caught out"
        title="Know what is due before it is due"
        lead="Every date that matters is tracked for you and brought to the top of your dashboard in good time."
        points={[
          "Right to work follow-up reminders at 90, 60 and 30 days.",
          "Visa and document expiry dates for every sponsored worker.",
          "Each record kept with its evidence, ready for an audit.",
        ]}
        media={<ReminderPreview />}
      />

      <Band
        tone="page"
        mediaFirst
        eyebrow="For sponsor licence holders"
        title="Ready for a Home Office visit, any day"
        lead="Premium keeps the records, reporting and checks a sponsor is expected to keep, and shows where each rule comes from."
        points={[
          "Reporting duties listed with their 10 working day deadlines.",
          "A job code checker with the current salary thresholds.",
          "An audit-ready sponsor file with every record and its evidence.",
        ]}
        media={<CompliancePreview />}
        actions={[
          {
            label: "Sponsor compliance in detail",
            href: "/sponsor-licence-compliance",
            variant: "gray",
          },
        ]}
      />

      <Section tone="raised" id="security">
        <SectionHeading
          eyebrow="Security"
          title="Built to protect personal data"
          lead="HR records are some of the most sensitive data a company holds. They are treated that way."
        />
        <FeatureGrid features={SECURITY} columns={4} className="mt-12" />
      </Section>

      <Section tone="page" id="plans">
        <div className="bg-elevated border-separator shadow-e2 rounded-sheet reveal mx-auto flex max-w-4xl flex-col items-center gap-6 border p-8 text-center md:flex-row md:p-10 md:text-left">
          <div className="flex-1">
            <p className="text-headline text-accent-text mb-2 tracking-wide uppercase">Plans</p>
            <h2 className="text-title-1 text-label font-bold tracking-tight">
              {`From ${money(PRICES.basicMonthly)} a month, every employee included`}
            </h2>
            <p className="text-body text-label-secondary mt-2">
              Basic for everyday HR. Premium for sponsor licence holders. Save up to 48% with a
              longer plan.
            </p>
          </div>
          <Link
            href="/pricing"
            prefetch={false}
            className="bg-accent text-on-accent rounded-pill hit-target motion-small inline-flex items-center px-6 py-3 font-semibold transition-transform hover:-translate-y-0.5"
          >
            Compare plans
          </Link>
        </div>
      </Section>

      <Section tone="raised" id="faq">
        <SectionHeading title="Questions people ask" className="mb-10" />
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
        title="Get your records in order today"
        lead="Create your account for free. Choose a plan when you are ready."
        actions={[{ label: SIGN_UP.label, href: SIGN_UP.href }]}
      />
    </>
  );
}
