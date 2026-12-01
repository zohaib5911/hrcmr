import { BadgeCheck, CalendarCheck, Hourglass, type LucideIcon } from "lucide-react";
import Image from "next/image";

import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

/** Example notices floating around the picture, as the product shows them. Decorative. */
const BADGES: readonly {
  icon: LucideIcon;
  title: string;
  detail: string;
  tone: string;
  place: string;
  motion: string;
}[] = [
  {
    icon: BadgeCheck,
    title: "Right to work checked",
    detail: "Share code verified today",
    tone: "bg-success-tint text-success",
    place: "-left-6 top-[18%]",
    motion: "float-slow",
  },
  {
    icon: Hourglass,
    title: "Visa expires in 28 days",
    detail: "Follow-up check booked",
    tone: "bg-warning-tint text-warning",
    place: "-right-8 top-[38%]",
    motion: "float-slower",
  },
  {
    icon: CalendarCheck,
    title: "Leave approved",
    detail: "3 days, bank holiday counted",
    tone: "bg-accent-tint text-accent-text",
    place: "left-[12%] -bottom-6",
    motion: "float-slower",
  },
];

function Badges() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 hidden lg:block">
      {BADGES.map((badge) => (
        <div
          key={badge.title}
          className={cn(
            "material-glass-thick rounded-card shadow-e3 absolute flex items-center gap-3 px-4 py-3",
            badge.place,
            badge.motion,
          )}
        >
          <span
            className={cn("inline-flex size-9 items-center justify-center rounded-xl", badge.tone)}
          >
            <Icon icon={badge.icon} size={20} />
          </span>
          <span className="flex flex-col">
            <span className="text-callout text-label font-semibold">{badge.title}</span>
            <span className="text-footnote text-label-secondary">{badge.detail}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

// Plain paths, not module imports: the type check runs before a build, when Next.js's image module
// types do not exist yet. Width and height are the captures' own size (1280 x 800).
const lightShot = "/marketing/dashboard-light.webp";
const darkShot = "/marketing/dashboard-dark.webp";

/**
 * The real dashboard in a glass window (U6.1.8). Both themes are drawn and CSS shows the one that
 * matches, so the picture follows the visitor's theme with no script. Fixed dimensions: nothing
 * shifts while it loads. Captured from the app (docs/screenshots/phase-25/u614-cards).
 */
export function HeroShot({ className }: { className?: string }) {
  const alt =
    "The dashboard: a set-up checklist, headline numbers for employees, leave and Right to Work, and cards for approvals, learning and recruitment.";
  const shared = {
    sizes: "(min-width: 1152px) 1088px, calc(100vw - 2rem)",
    width: 1280,
    height: 800,
    className: "rounded-control h-auto w-full",
  } as const;
  return (
    <div className={cn("glow-under relative isolate mx-auto max-w-5xl", className)}>
      <figure className="material-glass-thick rounded-sheet shadow-e3 p-2">
        <div aria-hidden className="flex gap-1.5 px-2 pt-1 pb-2">
          <span className="bg-danger-fill size-2.5 rounded-full opacity-70" />
          <span className="bg-warning-fill size-2.5 rounded-full opacity-70" />
          <span className="bg-success-fill size-2.5 rounded-full opacity-70" />
        </div>
        {/* Only the light picture is preloaded at high priority: two would compete for the first
          bytes on a phone. The dark one still loads at once, at low priority. */}
        <Image
          src={lightShot}
          alt={alt}
          {...shared}
          preload
          loading="eager"
          fetchPriority="high"
          className={cn(shared.className, "dark:hidden")}
        />
        <Image
          src={darkShot}
          alt={alt}
          {...shared}
          loading="eager"
          fetchPriority="low"
          className={cn(shared.className, "hidden dark:block")}
        />
      </figure>
      <Badges />
    </div>
  );
}
