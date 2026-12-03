import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import { Clock, LifeBuoy, ShieldCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { brand } from "@brand";

import { ContactForm } from "@/components/marketing/contact-form";
import { Section, SectionHeading } from "@/components/marketing/sections";
import { Icon } from "@/components/ui/icon";
import { AmbientBackdrop } from "@/components/ui/ambient-backdrop";

export const metadata: Metadata = pageMetadata(
  "/contact",
  "Contact",
  `Get in touch with the ${brand.name} team. We reply within one working day.`,
);

const NOTES: readonly { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: Clock,
    title: "A reply within one working day",
    body: "A real person reads every message, Monday to Friday, UK time.",
  },
  {
    icon: LifeBuoy,
    title: "Already a customer?",
    body: "Write from the e-mail address you sign in with, so we can find your account straight away.",
  },
  {
    icon: ShieldCheck,
    title: "Found a security issue?",
    body: "Choose “Something else” and tell us what you found. Please give us time to fix it before you share it.",
  },
];

export default function ContactPage() {
  return (
    <Section tone="page" className="relative isolate overflow-hidden">
      <AmbientBackdrop scope="section" />
      <div aria-hidden data-ambient-backdrop="section" className="aurora" />
      <SectionHeading
        level={1}
        title="Get in touch"
        highlight="in touch"
        lead="Questions about sponsor duties, plans or setting up? Tell us what you need."
        className="mb-12"
      />
      <div className="mx-auto grid max-w-5xl gap-8 md:grid-cols-[1fr_20rem]">
        <div className="bg-elevated border-separator rounded-sheet shadow-e2 border p-6 md:p-8">
          <ContactForm />
        </div>
        <ul className="flex flex-col gap-4" aria-label="Before you write">
          {NOTES.map((note) => (
            <li
              key={note.title}
              className="bg-elevated border-separator rounded-card shadow-e1 card-glow reveal border p-5"
            >
              <span className="icon-chip mb-3 inline-flex size-10 items-center justify-center rounded-xl">
                <Icon icon={note.icon} />
              </span>
              <h2 className="text-headline text-label">{note.title}</h2>
              <p className="text-callout text-label-secondary mt-1">{note.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}
