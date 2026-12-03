"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * The `reveal` tiles rise in as they scroll into view through CSS scroll-driven animations. A browser
 * without them (Firefox today) would show the tiles with no motion at all: this gives it the same
 * entrance with an IntersectionObserver. Only tiles still below the fold are hidden first, so nothing
 * the visitor can already see ever blinks out. Reduced motion, and browsers that do support the CSS,
 * get nothing from here.
 */
export function RevealObserver() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    if (CSS.supports("animation-timeline: view()")) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const below = Array.from(document.querySelectorAll<HTMLElement>(".reveal")).filter(
      (element) => element.getBoundingClientRect().top > window.innerHeight,
    );
    if (below.length === 0) return;
    for (const element of below) element.classList.add("reveal-pending");

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const element = entry.target as HTMLElement;
          element.classList.add("reveal-shown");
          element.classList.remove("reveal-pending");
          observer.unobserve(element);
        }
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    for (const element of below) observer.observe(element);
    return () => {
      observer.disconnect();
      for (const element of below) element.classList.remove("reveal-pending", "reveal-shown");
    };
  }, [pathname]);

  return null;
}
