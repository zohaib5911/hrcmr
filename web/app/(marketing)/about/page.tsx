import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import {
  BadgeCheck,
  BookOpenCheck,
  Building2,
  Coffee,
  Eye,
  HeartHandshake,
  Lock,
  PoundSterling,
  ScrollText,
  ShieldCheck,
  Store,
} from "lucide-react";

import { brand } from "@brand";

import { PreviewList } from "@/components/marketing/preview-list";
import {
  Band,
  CtaBand,
  FeatureGrid,
  Hero,
  Section,
  SectionHeading,
} from "@/components/marketing/sections";
import { SIGN_UP } from "@/lib/marketing-nav";

export const metadata: Metadata = pageMetadata(
  "/about",
  "About us",
  `Who we are, why ${brand.name} exists, and how we look after your people's records.`,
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
    body: "Two clear plans, priced for the whole company. No set-up fees and no charge per employee.",
  },
  {
    icon: HeartHandshake,
    title: "On your side",
    body: "We build for the person who does HR on top of everything else, and we answer to them.",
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
        eyebrow="About us"
        title="Built for employers who do not have an HR department"
        highlight="do not have an HR department"
        lead={`${brand.name} started from a simple idea: keeping good records and meeting sponsor duties should not need a specialist team.`}
      />
      <Band
        tone="raised"
        eyebrow="Our story"
        title="HR that small businesses can actually keep up with"
        lead="Most UK employers do not have an HR team. The owner or a manager keeps the records, books the leave, plans the rota and, for a sponsor licence holder, carries the Home Office duties as well. A missed date can cost a licence."
        points={[
          "We put every record, date and duty in one place, so nothing lives in a spreadsheet or an inbox.",
          "We work out the dates for you: leave, bank holidays, right to work follow-ups and reporting deadlines.",
          "We show what needs doing today, soonest first, so the important things are never missed.",
        ]}
      />
      <Section tone="page" id="principles">
        <SectionHeading
          eyebrow="What we believe"
          title="Four things we hold to"
          lead="They decide what we build, and what we leave out."
        />
        <FeatureGrid features={PRINCIPLES} columns={4} className="mt-12" />
      </Section>
      <Band
        tone="raised"
        mediaFirst
        eyebrow="Your data"
        title="Every bit of your data, encrypted"
        lead="HR records are personal, and we treat them that way. Everything you keep with us is protected with the strongest encryption available anywhere in the world, the same standard banks and governments rely on."
        points={[
          "Encrypted on its way to us, and encrypted again before it is stored.",
          "Each company's records are kept apart from every other's by the database itself.",
          "Every change is written to an audit trail you can read.",
          "Your data is yours: export all of it whenever you like.",
        ]}
        actions={[{ label: "How we keep it safe", href: "/security", variant: "gray" }]}
        media={
          <PreviewList
            caption="Your records"
            rows={[
              {
                icon: Lock,
                title: "Every bit encrypted",
                detail: "On the way and when stored",
                badge: "Protected",
                tone: "success",
              },
              {
                icon: ShieldCheck,
                title: "Your company only",
                detail: "Kept apart from everyone else",
                badge: "Private",
                tone: "info",
              },
              {
                icon: ScrollText,
                title: "Change recorded",
                detail: "Who, what and when",
                badge: "Logged",
                tone: "neutral",
              },
              {
                icon: Eye,
                title: "Seen by role",
                detail: "People see only what they should",
                badge: "By role",
                tone: "neutral",
              },
            ]}
          />
        }
      />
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
