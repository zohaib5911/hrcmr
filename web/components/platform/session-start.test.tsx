// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SessionStart, startFromBrowser, type StartResult } from "./session-start";

const KEY = "Owner-Key#2026-abcdefg";

async function enterKey(key = KEY) {
  await userEvent.type(await screen.findByLabelText("Admin access key"), key);
  await userEvent.click(screen.getByRole("button", { name: "Open the admin site" }));
}

describe("SessionStart", () => {
  it("shows the hidden key when the eye is pressed, and hides it again", async () => {
    render(<SessionStart next="/" run={vi.fn()} navigate={vi.fn()} />);
    const field = screen.getByLabelText("Admin access key");
    await userEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(field).toHaveAttribute("type", "text");
    await userEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(field).toHaveAttribute("type", "password");
  });

  it("asks for the access key, hides it, then goes on to the page the person asked for", async () => {
    const navigate = vi.fn();
    const run = vi.fn(async (): Promise<StartResult> => ({ ok: true }));
    render(<SessionStart next="/rules" run={run} navigate={navigate} />);
    expect(screen.getByLabelText("Admin access key")).toHaveAttribute("type", "password");
    expect(run).not.toHaveBeenCalled();
    await enterKey();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/rules"));
    expect(run).toHaveBeenCalledWith(KEY);
  });

  it("says when the key is missing or wrong, and clears it", async () => {
    const navigate = vi.fn();
    const run = vi.fn(async (): Promise<StartResult> => ({ ok: false, code: "ADMIN_KEY_WRONG" }));
    render(<SessionStart next="/rules" run={run} navigate={navigate} />);
    await userEvent.click(screen.getByRole("button", { name: "Open the admin site" }));
    expect(await screen.findByText("Enter the admin access key.")).toBeVisible();
    expect(run).not.toHaveBeenCalled();
    await enterKey("Wrong-Key#2026-guess!");
    expect(await screen.findByText("That access key is not right.")).toBeVisible();
    expect(screen.getByLabelText("Admin access key")).toHaveValue("");
    expect(navigate).not.toHaveBeenCalled();
  });

  it("sends other refusals to the refusal page with their code", async () => {
    const navigate = vi.fn();
    const run = async (): Promise<StartResult> => ({ ok: false, code: "ADMIN_KEY_LOCKED" });
    render(<SessionStart next="/rules" run={run} navigate={navigate} />);
    await enterKey();
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith("/session-required?code=ADMIN_KEY_LOCKED"),
    );
  });

  it("asks for a code when a step-up is needed, then starts the session with the key", async () => {
    const navigate = vi.fn();
    const run = vi
      .fn<(key: string) => Promise<StartResult>>()
      .mockResolvedValueOnce({ ok: false, code: "STEP_UP_REQUIRED" })
      .mockResolvedValueOnce({ ok: true });
    const stepUp = vi
      .fn<(code: string) => Promise<StartResult>>()
      .mockResolvedValueOnce({ ok: false, code: "INVALID_CODE" })
      .mockResolvedValueOnce({ ok: true });
    render(<SessionStart next="/rules" run={run} stepUp={stepUp} navigate={navigate} />);
    await enterKey();
    const field = await screen.findByLabelText("Code");
    await userEvent.type(field, "000000");
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("That code did not work. Try again.")).toBeVisible();
    expect(navigate).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText("Code"), "123 456");
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/rules"));
    expect(stepUp).toHaveBeenLastCalledWith("123456");
    expect(run).toHaveBeenCalledTimes(2);
    expect(run).toHaveBeenLastCalledWith(KEY);
  });

  it("goes to the home page when the next path is not safe", async () => {
    const navigate = vi.fn();
    const run = async (): Promise<StartResult> => ({ ok: true });
    render(<SessionStart next="//evil.example" run={run} navigate={navigate} />);
    await enterKey();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/"));
  });
});

describe("startFromBrowser", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    document.cookie = "csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT";
  });

  it("posts to the configured API origin with credentials and the CSRF header", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.configured.test/api/v1");
    document.cookie = "csrf=abc";
    const seen: Request[] = [];
    const fetchMock = vi.fn(async (req: Request) => {
      seen.push(req);
      return new Response(null, { status: 204 });
    });
    vi.stubGlobal("fetch", fetchMock);
    expect(await startFromBrowser(KEY)).toEqual({ ok: true });
    const req = seen[0]!;
    expect(await req.clone().json()).toEqual({ access_key: KEY });
    expect(req.url).toBe("https://api.configured.test/api/v1/auth/platform-session");
    expect(req.method).toBe("POST");
    expect(req.credentials).toBe("include");
    expect(req.headers.get("X-CSRF-Token")).toBe("abc");
  });

  it("returns the API's refusal code", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.configured.test/api/v1");
    document.cookie = "csrf=abc";
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: { code: "MFA_REQUIRED" } }), {
            status: 403,
            headers: { "content-type": "application/json" },
          }),
      ),
    );
    expect(await startFromBrowser(KEY)).toEqual({ ok: false, code: "MFA_REQUIRED" });
  });
});
