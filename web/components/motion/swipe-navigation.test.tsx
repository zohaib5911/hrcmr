// @vitest-environment jsdom
import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SWIPE_DISTANCE, SwipeNavigation, needsSwipeNavigation } from "./swipe-navigation";

const LINUX_CHROME =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";

function swipe(deltaX: number, deltaY = 0, ctrlKey = false) {
  window.dispatchEvent(new WheelEvent("wheel", { deltaX, deltaY, ctrlKey, deltaMode: 0 }));
}

describe("two-finger swipe navigation", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("is added only where the browser does not do it already", () => {
    expect(needsSwipeNavigation(LINUX_CHROME)).toBe(true);
    expect(needsSwipeNavigation("Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0) Safari/605")).toBe(
      false,
    );
    expect(needsSwipeNavigation("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0")).toBe(
      false,
    );
    expect(needsSwipeNavigation("Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Firefox/140.0")).toBe(
      false,
    );
    expect(needsSwipeNavigation("Mozilla/5.0 (Linux; Android 15) Chrome/140.0 Mobile")).toBe(false);
  });

  it("goes back, goes forward, and ignores short, vertical and pinch movements", () => {
    vi.useFakeTimers();
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(LINUX_CHROME);
    const back = vi.spyOn(window.history, "back").mockImplementation(() => undefined);
    const forward = vi.spyOn(window.history, "forward").mockImplementation(() => undefined);
    const { unmount } = render(<SwipeNavigation />);
    const arrow = document.querySelector(".swipe-arrow") as HTMLElement;

    act(() => {
      swipe(-SWIPE_DISTANCE / 2);
      swipe(-SWIPE_DISTANCE / 2);
    });
    expect(arrow.textContent).toBe("←");
    expect(arrow.style.opacity).toBe("1");
    act(() => vi.advanceTimersByTime(200));
    expect(back).toHaveBeenCalledTimes(1);
    expect(arrow.style.opacity).toBe("0");

    act(() => {
      swipe(SWIPE_DISTANCE + 10);
      vi.advanceTimersByTime(200);
    });
    expect(forward).toHaveBeenCalledTimes(1);

    act(() => {
      swipe(-40); // too short
      swipe(-300, 400); // mostly vertical
      swipe(-300, 0, true); // a pinch
      vi.advanceTimersByTime(200);
    });
    expect(back).toHaveBeenCalledTimes(1);

    unmount();
    expect(document.querySelector(".swipe-arrow")).toBeNull();
  });
});
