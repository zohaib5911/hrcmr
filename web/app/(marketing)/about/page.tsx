import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import { BadgeCheck, BookOpenCheck, Building2, Coffee, PoundSterling, Store } from "lucide-react";

import { brand } from "@brand";

import {
  CtaBand,
  FeatureGrid,
  Hero,
  Section,
  SectionHeading,
} from "@/components/marketing/sections";
import { SIGN_UP } from "@/lib/marketing-nav";

export const metadata: Metadata = pageMetadata(
  "/about",
  "About",
  `Why ${brand.name} exists and how we think about it.`,
);

const PRINCIPLES = [
  {
    icon: Coffee,
    title: "Calm over clever",
    body: "Open it, see what needs doing today, and get on with your day. No dashboards full of noise.",
  },
  {
    icon: BookOpenCheck,
    title: "Say what we know",
    body: "Where we give guidance we show the GOV.UK source and the date we checked it. We do not give legal advice.",
  },
  {
    icon: PoundSterling,
    title: "A fair, simple price",
    body: "One price for the whole company, however many people you employ. No set-up fees and no per-seat charges.",
  },
] as const;

const WHO = [
  {
    icon: Store,
    title: "Small employers",
    body: "Shops, salons, restaurants and offices that want tidy records, leave and rotas without a spreadsheet.",
  },
  {
    icon: BadgeCheck,
    title: "Sponsor licence holders",
    body: "Care providers, restaurants and tech firms that sponsor workers and must keep their Home Office records in order.",
  },
  {
    icon: Building2,
    title: "Growing teams",
    body: "Businesses adding people across several sites who need roles, approvals and an audit trail.",
  },
] as const;

export default function AboutPage() {
  return (
    <>
      <Hero
        eyebrow="About"
        title="Built for employers who do not have an HR department"
        highlight="do not have an HR department"
        lead={`${brand.name} started from a simple idea: keeping good records and meeting sponsor duties should not need a specialist team.`}
      />
      <Section tone="raised" id="principles">
        <SectionHeading
          eyebrow="How we work"
          title="Three things we hold to"
          lead="They decide what we build, and what we leave out."
        />
        <FeatureGrid features={PRINCIPLES} className="mt-12" />
      </Section>
      <Section tone="page" id="who">
        <SectionHeading
          eyebrow="Who it is for"
          title="Made for UK businesses of every kind"
          lead="If you employ people in the UK, and especially if you sponsor workers, it is built for you."
        />
        <FeatureGrid features={WHO} className="mt-12" />
      </Section>
      <Section tone="raised" id="talk">
        <SectionHeading
          title="Talk to us"
          lead="We are a small team and we read every message. Use the contact page and we will reply within one working day."
        />
      </Section>
      <CtaBand
        title="See if it fits your business"
        lead="Create your account for free and look around. No card needed."
        actions={[
          { label: SIGN_UP.label, href: SIGN_UP.href },
          { label: "Contact us", href: "/contact" as never, variant: "gray" },
        ]}
      />
    </>
  );
}
