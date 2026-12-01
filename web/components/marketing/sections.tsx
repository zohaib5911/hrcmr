import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { Route } from "next";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { AmbientBackdrop } from "@/components/ui/ambient-backdrop";

/**
 * The building blocks of the public website's pages (plan 5.9): full-width sections that alternate
 * between the page colour and the raised colour, centred copy at 720 px, and feature grids of three
 * or four tiles. Pages are made by stacking these.
 */

export interface Action {
  label: string;
  href: Route;
  variant?: "filled" | "tinted" | "gray" | "plain";
}

function Actions({ actions, className }: { actions: readonly Action[]; className?: string }) {
  if (actions.length === 0) return null;
  return (
    <div className={cn("flex flex-wrap items-center gap-3", className)}>
      {actions.map((action) => (
        <Button key={action.href} asChild size="lg" variant={action.variant ?? "filled"}>
          <Link href={action.href} prefetch={false}>
            {action.label}
          </Link>
        </Button>
      ))}
    </div>
  );
}

interface SectionProps {
  /** "raised" is the white (dark: grey) band, "page" is the page colour. Alternate them down a page. */
  tone?: "raised" | "page";
  id?: string;
  /** The accessible name of the section, when it has no visible heading of its own. */
  label?: string;
  className?: string;
  children: ReactNode;
}

export function Section({ tone = "raised", id, label, className, children }: SectionProps) {
  return (
    <section
      id={id}
      aria-label={label}
      className={cn(tone === "raised" ? "bg-elevated" : "bg-canvas", "py-16 md:py-24", className)}
    >
      <div className="page-marketing">
        {label ? <h2 className="sr-only">{label}</h2> : null}
        {children}
      </div>
    </section>
  );
}

interface HeadingProps {
  title: string;
  /** A word or phrase of the title drawn in the moving accent gradient. */
  highlight?: string;
  lead?: string;
  eyebrow?: string;
  /** Use 1 only once per page, for the hero. */
  level?: 1 | 2;
  /** On a tinted background the lead needs the stronger text colour to stay readable. */
  strongLead?: boolean;
  className?: string;
}

/** A centred title with an optional eyebrow above and a lead paragraph below, 720 px at most. */
export function SectionHeading({
  title,
  highlight,
  lead,
  eyebrow,
  level = 2,
  strongLead = false,
  className,
}: HeadingProps) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <div className={cn("mx-auto max-w-[45rem] text-center", level === 2 && "reveal", className)}>
      {eyebrow ? (
        <p className="text-headline text-accent-text mb-3 tracking-wide uppercase">{eyebrow}</p>
      ) : null}
      <Heading
        className={cn(
          level === 1 ? "text-hero" : "text-section font-bold tracking-tight",
          "text-label text-balance",
        )}
      >
        <Highlighted title={title} highlight={highlight} />
      </Heading>
      {lead ? (
        <p
          className={cn(
            "text-lead mt-5 text-pretty",
            strongLead ? "text-label" : "text-label-secondary",
          )}
        >
          {lead}
        </p>
      ) : null}
    </div>
  );
}

/** The title, with `highlight` (if it appears in it) in the accent gradient. */
function Highlighted({ title, highlight }: { title: string; highlight?: string | undefined }) {
  const at = highlight ? title.indexOf(highlight) : -1;
  if (!highlight || at < 0) return <>{title}</>;
  return (
    <>
      {title.slice(0, at)}
      <span className="text-gradient">{highlight}</span>
      {title.slice(at + highlight.length)}
    </>
  );
}

interface HeroProps {
  title: string;
  highlight?: string;
  lead: string;
  eyebrow?: string;
  actions?: readonly Action[];
  /** A product shot or illustration under the buttons. */
  children?: ReactNode;
}

/** A huge headline, a short sub-head and one pair of buttons: the first thing on a page. */
export function Hero({ title, highlight, lead, eyebrow, actions = [], children }: HeroProps) {
  return (
    <Section tone="page" className="relative isolate overflow-hidden pt-16 pb-12 md:pt-28 md:pb-20">
      <AmbientBackdrop scope="section" />
      <div aria-hidden data-ambient-backdrop="section" className="aurora" />
      <SectionHeading level={1} title={title} highlight={highlight} lead={lead} eyebrow={eyebrow} />
      <Actions actions={actions} className="mt-8 justify-center" />
      {children ? <div className="mt-12 md:mt-16">{children}</div> : null}
    </Section>
  );
}

export interface Feature {
  icon: LucideIcon;
  title: string;
  body: string;
}

/** Three or four tiles, each with an icon, a short title and a sentence or two. */
export function FeatureGrid({
  features,
  columns = 3,
  className,
}: {
  features: readonly Feature[];
  columns?: 3 | 4;
  className?: string;
}) {
  return (
    <ul
      className={cn(
        "grid gap-4 sm:grid-cols-2",
        columns === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4",
        className,
      )}
    >
      {features.map((feature) => (
        <li
          key={feature.title}
          className="bg-elevated border-separator shadow-e1 rounded-card card-glow reveal border p-6"
        >
          <span className="icon-chip mb-4 inline-flex size-12 items-center justify-center rounded-2xl">
            <Icon icon={feature.icon} size={24} />
          </span>
          <h3 className="text-title-3 text-label">{feature.title}</h3>
          <p className="text-body text-label-secondary mt-2">{feature.body}</p>
        </li>
      ))}
    </ul>
  );
}

interface BandProps {
  tone?: "raised" | "page";
  title: string;
  lead: string;
  eyebrow?: string;
  points?: readonly string[];
  /** A screenshot or illustration. It sits beside the words from 768 px and below them on a phone. */
  media?: ReactNode;
  /** Put the media on the left. Alternate this down a page. */
  mediaFirst?: boolean;
  actions?: readonly Action[];
}

/** Words on one side, a picture on the other. Full width, with the colour alternating down the page. */
export function Band({
  tone = "raised",
  title,
  lead,
  eyebrow,
  points = [],
  media,
  mediaFirst = false,
  actions = [],
}: BandProps) {
  return (
    <Section tone={tone}>
      <div className="grid items-center gap-10 md:grid-cols-2 md:gap-16">
        <div className={cn("reveal", mediaFirst && "md:order-2")}>
          {eyebrow ? (
            <p className="text-headline text-accent-text mb-3 tracking-wide uppercase">{eyebrow}</p>
          ) : null}
          <h2 className="text-section text-label font-bold tracking-tight text-balance">{title}</h2>
          <p className="text-lead text-label-secondary mt-5 text-pretty">{lead}</p>
          {points.length > 0 ? (
            <ul className="mt-6 flex flex-col gap-3">
              {points.map((point) => (
                <li key={point} className="text-body text-label flex gap-3">
                  <span aria-hidden className="bg-accent mt-2 size-1.5 shrink-0 rounded-full" />
                  {point}
                </li>
              ))}
            </ul>
          ) : null}
          <Actions actions={actions} className="mt-8" />
        </div>
        {media ? (
          <div className={cn("glow-under reveal isolate", mediaFirst && "md:order-1")}>
            <div className="float-slow">{media}</div>
          </div>
        ) : null}
      </div>
    </Section>
  );
}

/** The closing call to action: one sentence and one or two buttons. */
export function CtaBand({
  title,
  lead,
  actions,
}: {
  title: string;
  lead?: string;
  actions: readonly Action[];
}) {
  return (
    <section aria-label="Get started" className="relative isolate overflow-hidden py-16 md:py-24">
      {/* The accent gradient (U6.1.8). Decorative, so the accessibility scan leaves it out like the
          ambient backdrop; tokens.test.ts checks the card's text over both of its colours. */}
      <div
        aria-hidden
        data-ambient-backdrop="section"
        className="from-accent to-accent-pressed absolute inset-0 -z-10 bg-linear-to-br"
      />
      <div
        aria-hidden
        data-ambient-backdrop="section"
        className="aurora opacity-80 mix-blend-screen"
      />
      <div className="page-marketing">
        <div className="material-glass-thick rounded-sheet shadow-e3 reveal mx-auto max-w-3xl px-6 py-10 md:px-12">
          <SectionHeading title={title} lead={lead} strongLead />
          <Actions actions={actions} className="mt-8 justify-center" />
        </div>
      </div>
    </section>
  );
}
