"use client";

import { useEffect } from "react";

/** How far (in pixels of horizontal scroll) a swipe must travel to go back or forward. */
export const SWIPE_DISTANCE = 160;
/** A swipe has ended when no horizontal scroll has arrived for this long. */
const IDLE_MS = 140;

/**
 * Whether this browser needs our help: Safari, and Chrome and Edge on macOS, Windows and ChromeOS,
 * already go back and forward with a two-finger swipe, and Firefox does on Linux too. Chromium on
 * Linux does not, so only there is the gesture added (adding it elsewhere would move twice).
 */
export function needsSwipeNavigation(userAgent: string): boolean {
  return /Linux/.test(userAgent) && !/Android|CrOS|Firefox/.test(userAgent);
}

/** Whether something under the pointer can still scroll sideways in this direction (a wide table). */
export function scrollsSideways(start: Element | null, deltaX: number): boolean {
  for (let element = start; element && element !== document.body; element = element.parentElement) {
    const style = getComputedStyle(element);
    if (!/(auto|scroll)/.test(style.overflowX)) continue;
    if (element.scrollWidth <= element.clientWidth) continue;
    const atStart = element.scrollLeft <= 0;
    const atEnd = element.scrollLeft + element.clientWidth >= element.scrollWidth - 1;
    if ((deltaX < 0 && !atStart) || (deltaX > 0 && !atEnd)) return true;
  }
  return false;
}

/**
 * A two-finger swipe on a touchpad goes back (fingers to the right) or forward (to the left), with
 * an arrow at the edge of the screen that fills as the swipe travels, as in Safari. Horizontal
 * scrolling inside a table, a pinch (Ctrl + wheel) and mostly-vertical scrolling are left alone.
 */
export function SwipeNavigation() {
  useEffect(() => {
    if (!needsSwipeNavigation(navigator.userAgent)) return;

    const arrow = document.createElement("div");
    arrow.className = "swipe-arrow";
    arrow.setAttribute("aria-hidden", "true");
    document.body.append(arrow);

    let travelled = 0;
    let idle: ReturnType<typeof setTimeout> | undefined;

    const draw = () => {
      const progress = Math.min(Math.abs(travelled) / SWIPE_DISTANCE, 1);
      const back = travelled < 0;
      arrow.textContent = back ? "←" : "→";
      arrow.style.left = back ? `${-44 + progress * 64}px` : "";
      arrow.style.right = back ? "" : `${-44 + progress * 64}px`;
      arrow.style.opacity = String(progress);
      arrow.style.outline = progress >= 1 ? "2px solid var(--color-accent, Highlight)" : "";
    };

    const finish = () => {
      if (travelled <= -SWIPE_DISTANCE) window.history.back();
      else if (travelled >= SWIPE_DISTANCE) window.history.forward();
      travelled = 0;
      draw();
    };

    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL) return;
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY) * 1.5) return;
      const target = event.target instanceof Element ? event.target : null;
      if (scrollsSideways(target, event.deltaX)) return;
      travelled += event.deltaX;
      draw();
      clearTimeout(idle);
      idle = setTimeout(finish, IDLE_MS);
    };

    window.addEventListener("wheel", onWheel, { passive: true });
    return () => {
      window.removeEventListener("wheel", onWheel);
      clearTimeout(idle);
      arrow.remove();
    };
  }, []);

  return null;
}
