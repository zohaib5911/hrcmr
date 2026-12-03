/**
 * The accessibility check used by every browser test that wants one: axe-core against WCAG 2.2 A and
 * AA plus best practice, with a short, explained list of results that are accepted (below).
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

import { settled } from "./settle";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

/**
 * Some contrast checks axe genuinely cannot make, and reports as "incomplete": text over a
 * translucent material on a gradient, an empty input (no text yet; its floating label is a separate
 * element that IS checked), a one-character unit, and text beside an SVG. Nothing else may be undecided.
 * The colour pairs behind them are checked by tests/unit/design/tokens.test.ts.
 */
const TRANSLUCENT = /material-(chrome|sheet)/;
const UNDECIDABLE = /Element has no value|content is too short|contains an image node/;

/**
 * What is accepted, and why. Everything else must be clean.
 *
 *  - Layers: axe cannot read the contrast of text that another layer partly covers (the sticky jump
 *    bar, an open popover, a toast), and says "incomplete". The pairs themselves are tested in
 *    tests/unit/design/tokens.test.ts. A toast also covers page buttons for a few seconds by design,
 *    which trips the 24 px target-size rule on the buttons underneath.
 *  - Modals: Radix marks everything behind an open modal `aria-hidden` (data-aria-hidden) and traps
 *    focus, so the hidden page cannot be reached. Axe still reports hidden elements that contain
 *    focusable ones, and the (hidden) page heading.
 *  - Portals: overlays are drawn outside <main> by design, so the best-practice `region` rule does
 *    not apply to them.
 *  - A popover trigger's aria-controls points at content in a portal (or, while closed, not yet in the
 *    DOM), which is valid; axe marks that pattern "needs review".
 */
const OBSCURED =
  /partially obscured by another element|partially overlaps other elements|overlapped by another element/;
const BEHIND_MODAL = /data-aria-hidden="true"|data-radix-focus-guard/;
const PORTAL = /data-radix-|role="(?:dialog|alertdialog|menu|tooltip|listbox)"/;

/**
 * Inactive controls are exempt from contrast (WCAG 1.4.3). Axe exempts a disabled button itself, but
 * not the text span inside our Button (components/ui/button.tsx), which it then reads at 50% opacity.
 */
const INACTIVE = 'button:disabled *, [aria-disabled="true"]:not([aria-busy="true"]) *';

export interface Mode {
  /** A modal is open: everything behind it is hidden from assistive technology. */
  modal?: boolean;
  /** Some overlay is open or showing. */
  overlay?: boolean;
}

function accepted(
  rule: string,
  html: string,
  message: string,
  summary: string,
  mode: Mode,
): boolean {
  if (OBSCURED.test(message)) return true;
  // Whatever an open overlay shows lives in a portal outside <main>; nothing else may.
  if (rule === "region" && (PORTAL.test(html) || mode.modal || mode.overlay)) return true;
  if (rule === "aria-valid-attr-value" && /aria-controls/.test(html) && /aria-haspopup/.test(html))
    return true;
  if ((mode.overlay || mode.modal) && rule === "target-size" && /partially obscured/.test(summary))
    return true;
  // Behind a modal, Radix hides <main> and with it the page heading.
  if (mode.modal && (rule === "page-has-heading-one" || rule === "landmark-one-main")) return true;
  if (mode.modal && rule === "aria-hidden-focus" && BEHIND_MODAL.test(html)) return true;
  return false;
}

/**
 * The ambient backdrop (components/ui/ambient-backdrop.tsx) is a gradient, and axe can decide no
 * contrast over a gradient. It is hidden for the scan only, so axe still decides every text on the
 * plain canvas; tests/unit/design/tokens.test.ts checks every text token on each translucent
 * surface over the backdrop's strongest tint, which is the worst it can be.
 */
async function withoutBackdrop<T>(page: Page, run: () => Promise<T>): Promise<T> {
  const toggle = (hidden: boolean) =>
    page.evaluate((hide) => {
      for (const element of document.querySelectorAll<HTMLElement>("[data-ambient-backdrop]")) {
        element.style.visibility = hide ? "hidden" : "";
      }
      // The same for the decorative glow behind product pictures (a blurred ::before, OWN-3) and
      // for gradient-filled headline words: axe reads them as "undecided". For the scan the glow
      // is set aside and each word takes its solid colour, as it does with "increase contrast"
      // (globals.css); the gradient only blends that colour with --label, both checked by the
      // token tests.
      for (const element of document.querySelectorAll<HTMLElement>(
        ".glow-under, [data-glow-under]",
      )) {
        element.classList.toggle("glow-under", !hide);
        if (hide) element.dataset.glowUnder = "";
        else delete element.dataset.glowUnder;
      }
      for (const element of document.querySelectorAll<HTMLElement>(".text-gradient")) {
        element.style.background = hide ? "none" : "";
        element.style.color = hide ? "var(--accent-text)" : "";
      }
      // Rows that arrived after settled() may still be rising in (U6.1.9 stagger-rise): axe must
      // judge the colours they settle at, so any finite animation is finished now.
      if (hide) {
        for (const animation of document.getAnimations()) {
          if (animation.effect?.getComputedTiming().iterations !== Infinity) animation.finish();
        }
      }
    }, hidden);
  await toggle(true);
  try {
    return await run();
  } finally {
    await toggle(false);
  }
}

export async function audit(page: Page, where: string, mode: Mode = {}) {
  await settled(page);
  const results = await withoutBackdrop(page, () =>
    new AxeBuilder({ page }).withTags(TAGS).analyze(),
  );

  // Only contrast is exempt: inactive controls must still have valid names, roles and ARIA.
  for (const result of [...results.violations, ...results.incomplete]) {
    if (result.id !== "color-contrast") continue;
    const inactive = await Promise.all(
      result.nodes.map(async (node) => {
        const target = node.target[0];
        // Keep complex frame/shadow targets checked rather than exempting an ambiguous element.
        if (node.target.length !== 1 || typeof target !== "string") return false;
        // A toast or closing sheet may disappear after axe's snapshot. Keep its result checked
        // instead of waiting for that transient element to return.
        return page
          .locator(target)
          .evaluateAll(
            (elements, selector) =>
              elements.length === 1 && elements[0]?.matches(selector) === true,
            INACTIVE,
          );
      }),
    );
    result.nodes = result.nodes.filter((_, index) => !inactive[index]);
  }

  const violations = results.violations.flatMap((v) =>
    v.nodes
      .filter((n) => !accepted(v.id, n.html, n.any[0]?.message ?? "", n.failureSummary ?? "", mode))
      .map(
        (n) =>
          `${where} [${v.impact}] ${v.id}: ${n.target.join(" ")} => ${n.failureSummary?.split("\n")[1] ?? ""}`,
      ),
  );
  expect(violations).toEqual([]);

  const undecided = results.incomplete.flatMap((item) =>
    item.nodes
      .filter((node) => {
        const message = node.any[0]?.message ?? "";
        if (TRANSLUCENT.test(node.html) || UNDECIDABLE.test(message)) return false;
        return !accepted(item.id, node.html, message, node.failureSummary ?? "", mode);
      })
      .map(
        (node) => `${where} ${item.id}: ${node.html.slice(0, 90)} => ${node.any[0]?.message ?? ""}`,
      ),
  );
  expect(undecided).toEqual([]);
}
