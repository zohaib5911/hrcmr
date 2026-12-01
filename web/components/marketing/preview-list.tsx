import type { LucideIcon } from "lucide-react";

import { CARD_VARIANTS } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { StatusChip } from "@/components/ui/status-chip";
import { cn } from "@/lib/utils";

export interface PreviewRow {
  icon: LucideIcon;
  title: string;
  detail: string;
  badge?: string;
  tone?: "success" | "warning" | "danger" | "info" | "neutral";
}

/**
 * A small picture of a screen in the product, drawn with the product's own parts: a caption and a
 * few rows, each with an icon, two lines and a status chip. An illustration with example rows,
 * never live data.
 */
export function PreviewList({
  caption,
  rows,
  className,
}: {
  caption: string;
  rows: readonly PreviewRow[];
  className?: string;
}) {
  return (
    <figure className={cn(CARD_VARIANTS.glass, "shadow-e3 p-2", className)}>
      <figcaption className="text-caption text-label-secondary flex items-center gap-2 px-3 pt-2 pb-1 font-medium tracking-wider uppercase">
        <span aria-hidden className="bg-success-fill pulse-dot size-2 rounded-full" />
        {caption}
      </figcaption>
      <ul className="divide-separator divide-y">
        {rows.map((row) => (
          <li key={row.title} className="flex items-center gap-3 px-3 py-3">
            <span className="icon-chip grid size-9 shrink-0 place-items-center rounded-xl">
              <Icon icon={row.icon} size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-callout text-label font-medium">{row.title}</p>
              <p className="text-footnote text-label-secondary">{row.detail}</p>
            </div>
            {row.badge ? <StatusChip tone={row.tone ?? "neutral"}>{row.badge}</StatusChip> : null}
          </li>
        ))}
      </ul>
    </figure>
  );
}
