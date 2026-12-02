// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/toast";
import type { components } from "@/lib/api/client";

import { BillingPage } from "./billing-page";

const { attempt } = vi.hoisted(() => ({ attempt: vi.fn() }));
vi.mock("@/lib/auth/request", () => ({ attempt, baseUrl: () => "/api/v1" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

beforeEach(() => {
  attempt.mockReset();
  attempt.mockResolvedValue({ ok: true, data: null }); // the page's own read of the latest export
});

const NO_EXPORT_YET = { ok: true, data: null };

type Billing = components["schemas"]["BillingOut"];

const EXPORT: components["schemas"]["ExportOut"] = {
  id: "8f9c2c1e-0000-4000-8000-000000000001",
  status: "ready",
  created_at: "2026-11-09T09:00:00Z",
  finished_at: "2026-11-09T09:02:00Z",
  expires_at: "2026-11-16T09:02:00Z",
  error_code: null,
};

const NOW = "2026-11-09T10:00:00Z";

function billing(overrides: Partial<Billing>): Billing {
  return {
    cancel_at: null,
    comp_until: null,
    ends_at: null,
    has_billing_account: false,
    payment_grace_ends_at: null,
    payments_enabled: true,
    plan: "free",
    tier: "free",
    renews: false,
    simulated_checkout: false,
    started_at: null,
    subscription_status: null,
    support_email: "support@example.com",
    ...overrides,
  };
}

function renderPage(value: Billing) {
  return render(
    <ToastProvider>
      <BillingPage billing={value} checkout={undefined} now={NOW} />
    </ToastProvider>,
  );
}

describe("BillingPage complimentary access (C3.1.14)", () => {
  it("says until when the access is complimentary, so the company is not offered a plan as if it had none", () => {
    renderPage(billing({ comp_until: "2027-01-15T12:00:00Z" }));
    expect(screen.getByText("Complimentary access", { exact: true })).toBeInTheDocument();
    expect(screen.getByText(/Complimentary access until 15 Jan 2027/)).toBeInTheDocument();
  });

  it("says nothing about it once the complimentary access has ended", () => {
    renderPage(billing({ comp_until: "2026-10-01T12:00:00Z" }));
    expect(screen.queryByText(/Complimentary access/)).toBeNull();
  });
});

describe("BillingPage data export (C3.1.11)", () => {
  it("asks for the password when the export needs a fresh sign-in, then requests the export", async () => {
    attempt
      .mockResolvedValueOnce(NO_EXPORT_YET)
      .mockResolvedValueOnce({
        ok: false,
        problem: { code: "STEP_UP_REQUIRED", message: "Confirm it is you." },
      })
      .mockResolvedValueOnce({ ok: true, data: undefined })
      .mockResolvedValueOnce({ ok: true, data: { ...EXPORT, status: "queued" } });
    const user = userEvent.setup();
    renderPage(billing({}));
    await user.click(screen.getByRole("button", { name: "Request an export" }));
    await user.type(await screen.findByLabelText("Your password"), "a long passphrase here");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Preparing your export")).toBeInTheDocument();
    expect(screen.queryByText(/e-mail/)).toBeNull();
    expect(attempt).toHaveBeenCalledTimes(4);
  });

  it("offers the download on the page once the export is ready, with no e-mail needed", async () => {
    attempt.mockResolvedValueOnce({ ok: true, data: EXPORT });
    renderPage(billing({}));
    const link = await screen.findByRole("link", { name: "Download the zip" });
    expect(link).toHaveAttribute("href", `/api/v1/companies/me/exports/${EXPORT.id}/download`);
    expect(screen.getByText(/Download it by 16 Nov 2026/)).toBeInTheDocument();
  });

  it("shows the API's message when an export is already being prepared", async () => {
    attempt.mockResolvedValueOnce(NO_EXPORT_YET).mockResolvedValueOnce({
      ok: false,
      problem: {
        code: "EXPORT_IN_PROGRESS",
        message: "An export is already being prepared. It will be ready soon.",
      },
    });
    const user = userEvent.setup();
    renderPage(billing({}));
    await user.click(screen.getByRole("button", { name: "Request an export" }));
    expect(
      await screen.findByText("An export is already being prepared. It will be ready soon."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Confirm it is you" })).toBeNull();
  });
});

describe("BillingPage plan step-up (T25.3)", () => {
  it("reauthenticates and retries the same checkout plan", async () => {
    const post = vi.fn().mockResolvedValue({});
    const get = vi.fn().mockResolvedValue({});
    const requests: unknown[] = [];
    attempt.mockImplementation(
      async (call: (api: { POST: typeof post; GET: typeof get }) => unknown) => {
        const before = post.mock.calls.length;
        await call({ POST: post, GET: get });
        if (post.mock.calls.length === before) return NO_EXPORT_YET; // the latest-export read
        requests.push(post.mock.calls.at(-1));
        if (requests.length === 1) {
          return {
            ok: false,
            problem: { code: "STEP_UP_REQUIRED", message: "Confirm it is you." },
          };
        }
        if (requests.length === 2) return { ok: true, data: undefined };
        return {
          ok: false,
          problem: { code: "PAYMENTS_UNAVAILABLE", message: "Try again later." },
        };
      },
    );
    const user = userEvent.setup();
    renderPage(billing({}));
    await user.click(screen.getByRole("radio", { name: "3 years" }));
    await user.click(screen.getByRole("radio", { name: "Pay once, renew myself" }));
    await user.click(screen.getByRole("button", { name: "Choose Premium" }));
    await user.type(await screen.findByLabelText("Your password"), "a long passphrase here");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Try again later.")).toBeInTheDocument();
    expect(requests).toEqual([
      ["/billing/checkout-session", { body: { plan: "premium_3y_once" } }],
      ["/auth/step-up", { body: { password: "a long passphrase here" } }],
      ["/billing/checkout-session", { body: { plan: "premium_3y_once" } }],
    ]);
  });

  it("reauthenticates and retries cancellation without requesting an export", async () => {
    const post = vi.fn().mockResolvedValue({});
    const get = vi.fn().mockResolvedValue({});
    const requests: unknown[] = [];
    attempt.mockImplementation(
      async (call: (api: { POST: typeof post; GET: typeof get }) => unknown) => {
        const before = post.mock.calls.length;
        await call({ POST: post, GET: get });
        if (post.mock.calls.length === before) return NO_EXPORT_YET; // the latest-export read
        requests.push(post.mock.calls.at(-1));
        if (requests.length === 1) {
          return {
            ok: false,
            problem: { code: "STEP_UP_REQUIRED", message: "Confirm it is you." },
          };
        }
        if (requests.length === 2) return { ok: true, data: undefined };
        return { ok: true, data: { ends_at: "2027-11-09T10:00:00Z" } };
      },
    );
    const user = userEvent.setup();
    renderPage(
      billing({
        plan: "premium_1y",
        renews: true,
        tier: "premium",
        subscription_status: "active",
        started_at: "2026-10-01T10:00:00Z",
        ends_at: "2027-11-09T10:00:00Z",
      }),
    );
    await user.click(screen.getByRole("button", { name: "Cancel subscription" }));
    await user.click(screen.getByRole("button", { name: /^Cancel subscription$/ }));
    await user.type(await screen.findByLabelText("Your password"), "a long passphrase here");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText(/Your plan ends on/)).toBeInTheDocument();
    expect(requests).toEqual([
      ["/billing/cancel"],
      ["/auth/step-up", { body: { password: "a long passphrase here" } }],
      ["/billing/cancel"],
    ]);
  });
});
