import { describe, expect, it } from "vitest";

import { MIN_PASSWORD_LENGTH, passwordStrength, suggestPassword } from "./password";

describe("suggestPassword", () => {
  it("makes four groups of five unambiguous characters that rate Strong", () => {
    const password = suggestPassword();
    expect(password).toMatch(/^[a-km-zA-HJ-NP-Z2-9]{5}(-[a-km-zA-HJ-NP-Z2-9]{5}){3}$/);
    expect([...password].length).toBeGreaterThanOrEqual(MIN_PASSWORD_LENGTH);
    expect(passwordStrength(password).meetsMinimum).toBe(true);
  });

  it("is different each time", () => {
    expect(new Set(Array.from({ length: 50 }, () => suggestPassword())).size).toBe(50);
  });

  it("skips bytes that would bias the alphabet", () => {
    const bytes = [255, 254, 0];
    let index = 0;
    const password = suggestPassword((buffer) => {
      buffer[0] = bytes[index++ % bytes.length] ?? 0;
      return buffer;
    });
    expect(password.replace(/-/g, "")).toBe("a".repeat(20));
  });
});
