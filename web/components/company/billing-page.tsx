"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { PageHeader } from "@/components/app/page-header";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { StatusChip } from "@/components/ui/status-chip";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { PlanPicker } from "@/components/marketing/plan-picker";
import { attempt, baseUrl, type Problem } from "@/lib/auth/request";
import type { components } from "@/lib/api/client";
import { isPlanKey, money, PLAN_INFO, type PlanKey } from "@/lib/plans";

import { FormSheet } from "./form-sheet";

type Billing = components["schemas"]["BillingOut"];
type Plan = PlanKey;

/** A plan paid once can be paid for again in its last 60 days (the API allows the same window). */
const RENEW_WINDOW_DAYS = 60;

type Tone = "success" | "info" | "warning" | "neutral";

/** Stripe's subscription statuses, and the words a person sees for them. */
const STATUS: Record<string, { label: string; tone: Tone }> = {
  active: { label: "Active", tone: "success" },
  trialing: { label: "Trial", tone: "info" },
  past_due: { label: "Payment due", tone: "warning" },
  canceled: { label: "Cancelled", tone: "neutral" },
  refunded: { label: "Refunded", tone: "neutral" },
  disputed: { label: "Ended: payment disputed", tone: "warning" },
};

/** Stripe's statuses in which a paid plan is still the company's plan (as the API counts them). */
const LIVE = new Set<string>(["active", "trialing", "past_due"]);

const LONDON_DATE = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/London",
});

function onDay(instant: string | null): string {
  return instant ? LONDON_DATE.format(new Date(instant)) : "";
}

/** Is ``moment`` before ``instant``? False when there is no instant. */
function before(instant: string | null, moment: Date): boolean {
  return instant !== null && moment.getTime() < new Date(instant).getTime();
}

function paidPlan(billing: Billing): Plan | null {
  return isPlanKey(billing.plan) ? billing.plan : null;
}

/** Within ``days`` of ``instant``, and before it. */
function within(instant: string | null, moment: Date, days: number): boolean {
  if (instant === null) return false;
  const left = new Date(instant).getTime() - moment.getTime();
  return left > 0 && left <= days * 86_400_000;
}

function isLive(billing: Billing, plan: Plan | null, moment: Date): boolean {
  if (plan === null || !LIVE.has(billing.subscription_status ?? "")) return false;
  return billing.ends_at === null || before(billing.ends_at, moment);
}

/**
 * The company's plan (plan 8.16). The page is decided on the server's clock (``now``), so what
 * is shown and what the API then allows agree. Only a Company Admin gets the plan at all.
 */
export function BillingPage({
  billing,
  checkout,
  now,
}: {
  billing: Billing | null;
  checkout: string | undefined;
  now: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportNote, setExportNote] = useState<{
    tone: "success" | "warning" | "danger";
    title: string;
    text: string;
  } | null>(null);
  const [exportStepUp, setExportStepUp] = useState(false);
  const [pendingPlanAction, setPendingPlanAction] = useState<Plan | "cancel" | null>(null);
  const [exportPassword, setExportPassword] = useState("");
  const [exportStepUpProblem, setExportStepUpProblem] = useState<Problem | null>(null);
  const [latestExport, setLatestExport] = useState<DataExport | null>(null);
  const moment = new Date(now);
  const preparing = latestExport?.status === "queued";

  // The newest export, and its progress while it is being prepared: the download appears here.
  useEffect(() => {
    if (!billing) return;
    let active = true;
    const load = () =>
      void attempt((api) => api.GET("/companies/me/export")).then((outcome) => {
        if (active && outcome.ok) setLatestExport(outcome.data ?? null);
      });
    if (!preparing) load();
    const timer = preparing ? window.setInterval(load, 5000) : undefined;
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [billing, preparing]);

  if (!billing) {
    return (
      <>
        <PageHeader title="Billing" description="The company's plan and payment details." />
        <Alert tone="info" title="Only Company Admins can see this">
          Ask a Company Admin to look after the company&apos;s plan.
        </Alert>
      </>
    );
  }

  const plan = paidPlan(billing);
  const live = isLive(billing, plan, moment);
  const pastDue = billing.subscription_status === "past_due";
  const inGrace = pastDue && before(billing.payment_grace_ends_at, moment);
  const lapsed = pastDue && billing.payment_grace_ends_at !== null && !inGrace;
  const info = plan ? PLAN_INFO[plan] : null;
  const renewByHand =
    live && info !== null && !info.renews && within(billing.ends_at, moment, RENEW_WINDOW_DAYS);
  const status: { label: string; tone: Tone } | undefined = billing.subscription_status
    ? STATUS[billing.subscription_status]
    : undefined;

  async function openPortal() {
    setBusy(true);
    const outcome = await attempt((api) => api.POST("/billing/portal-session"));
    if (outcome.ok) {
      window.location.assign(outcome.data.url);
      return;
    }
    setBusy(false);
    toast.show({ title: outcome.problem.message, tone: "danger" });
  }

  async function choose(next: Plan) {
    setBusy(true);
    const outcome = await attempt((api) =>
      api.POST("/billing/checkout-session", { body: { plan: next } }),
    );
    if (outcome.ok) {
      window.location.assign(outcome.data.url);
      return;
    }
    setBusy(false);
    if (outcome.problem.code === "STEP_UP_REQUIRED") {
      setPendingPlanAction(next);
      setExportStepUpProblem(null);
      setExportStepUp(true);
      return;
    }
    toast.show({ title: outcome.problem.message, tone: "danger" });
  }

  /** Asks for the export (C3.1.11). A recent sign-in is needed: the step-up sheet asks for it. */
  async function requestExport(): Promise<void> {
    setExportBusy(true);
    const outcome = await attempt((api) => api.POST("/companies/me/export"));
    setExportBusy(false);
    if (outcome.ok) {
      setExportNote(null);
      setLatestExport(outcome.data);
      return;
    }
    if (outcome.problem.code === "STEP_UP_REQUIRED") {
      setExportStepUp(true);
      return;
    }
    const inProgress = outcome.problem.code === "EXPORT_IN_PROGRESS";
    setExportNote({
      tone: inProgress ? "warning" : "danger",
      title: inProgress ? "An export is already being prepared" : "The export was not started",
      text: outcome.problem.message,
    });
  }

  async function confirmExportPassword(event: FormEvent): Promise<void> {
    event.preventDefault();
    setExportBusy(true);
    const confirmed = await attempt((api) =>
      api.POST("/auth/step-up", { body: { password: exportPassword } }),
    );
    setExportBusy(false);
    setExportPassword("");
    if (!confirmed.ok) {
      setExportStepUpProblem(confirmed.problem);
      return;
    }
    setExportStepUp(false);
    setExportStepUpProblem(null);
    const action = pendingPlanAction;
    setPendingPlanAction(null);
    if (action === "cancel") await cancel();
    else if (action !== null) await choose(action);
    else await requestExport();
  }

  async function cancel() {
    const outcome = await attempt((api) => api.POST("/billing/cancel"));
    if (!outcome.ok) {
      if (outcome.problem.code === "STEP_UP_REQUIRED") {
        setPendingPlanAction("cancel");
        setExportStepUpProblem(null);
        setExportStepUp(true);
        return;
      }
      toast.show({ title: outcome.problem.message, tone: "danger" });
      return;
    }
    toast.show({
      title: `Your plan ends on ${onDay(outcome.data.ends_at)}`,
      description: "It will not renew.",
      tone: "success",
    });
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Billing"
        description="The company's plan, cancelling renewal, and payment details."
      />

      {checkout === "success" && billing.simulated_checkout ? (
        <Alert tone="success" title="Your plan is active">
          This is a development machine without Stripe, so no payment was taken.
        </Alert>
      ) : checkout === "success" ? (
        <Alert tone="success" title="Thank you">
          Your plan starts once Stripe confirms the payment. If it still says Free, refresh this
          page in a minute.
        </Alert>
      ) : null}
      {checkout === "cancelled" ? (
        <Alert tone="info" title="Checkout was cancelled">
          Nothing was charged.
        </Alert>
      ) : null}
      {!billing.payments_enabled ? (
        <Alert tone="info" title="Online payment is not available yet">
          Contact support to set up a plan.
        </Alert>
      ) : null}
      {inGrace ? (
        <Alert tone="warning" title="Your last payment did not go through">
          Full access continues until {onDay(billing.payment_grace_ends_at)}. Update your payment
          details before then.
        </Alert>
      ) : null}
      {lapsed ? (
        <Alert tone="danger" title="Full access has ended">
          Your last payment did not go through. Update your payment details to carry on.
        </Alert>
      ) : null}
      {before(billing.comp_until, moment) ? (
        <Alert tone="info" title="Complimentary access">
          Complimentary access until {onDay(billing.comp_until)}.
        </Alert>
      ) : null}

      <Card>
        <CardHeader title="Your plan" headingLevel={2} />
        <CardBody>
          <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-3">
            <dt className="text-label-secondary">Plan</dt>
            <dd className="text-label">{info ? info.name : "Free"}</dd>
            <dt className="text-label-secondary">Price</dt>
            <dd className="text-label">{info ? `${money(info.price)} ${info.cadence}` : "Free"}</dd>
            <dt className="text-label-secondary">Renewal</dt>
            <dd className="text-label">
              {!live || plan === null
                ? "Not applicable"
                : billing.cancel_at
                  ? `Ends ${onDay(billing.cancel_at)}. It will not renew.`
                  : billing.renews
                    ? `Renews ${onDay(billing.ends_at)}`
                    : `Runs until ${onDay(billing.ends_at)}. Renew it here in its last ${RENEW_WINDOW_DAYS} days.`}
            </dd>
            <dt className="text-label-secondary">Status</dt>
            <dd>
              <StatusChip tone={status?.tone ?? "neutral"}>
                {status?.label ?? (plan ? "Not active" : "Free")}
              </StatusChip>
            </dd>
            <dt className="text-label-secondary">Started</dt>
            <dd className="text-label">{billing.started_at ? onDay(billing.started_at) : "—"}</dd>
          </dl>
        </CardBody>
      </Card>

      {!live && billing.payments_enabled ? (
        <section aria-labelledby="choose-plan" className="flex flex-col gap-6">
          <h2 id="choose-plan" className="text-title-3 text-label">
            Choose a plan
          </h2>
          <PlanPicker action={{ kind: "choose", onChoose: (next) => void choose(next), busy }} />
        </section>
      ) : null}

      {renewByHand ? (
        <Card>
          <CardHeader
            title="Renew your plan"
            headingLevel={2}
            description={`Your plan ends on ${onDay(billing.ends_at)}. Pay for the next term now and it starts the day this one ends.`}
          />
          <CardBody className="flex flex-wrap gap-3">
            {(["premium_1y_once", "premium_3y_once"] as const).map((key) => (
              <Button key={key} disabled={busy} onClick={() => void choose(key)}>
                {`${PLAN_INFO[key].name}: ${money(PLAN_INFO[key].price)}`}
              </Button>
            ))}
          </CardBody>
        </Card>
      ) : null}

      {live && plan !== null ? (
        <Card>
          <CardHeader title="Cancel your plan" headingLevel={2} />
          <CardBody className="flex flex-col gap-4">
            {billing.renews && billing.cancel_at === null ? (
              <>
                <p className="text-label-secondary">
                  Cancelling stops the renewal. Your plan stays active until{" "}
                  {onDay(billing.ends_at)}, the end of the period you have paid for. There is no
                  refund.
                </p>
                <ConfirmDialog
                  trigger={<Button variant="gray">Cancel subscription</Button>}
                  title="Cancel your subscription?"
                  description={`Your plan stays active until ${onDay(billing.ends_at)}, then it ends and nothing more is charged.`}
                  confirmLabel="Cancel subscription"
                  destructive
                  onConfirm={cancel}
                />
              </>
            ) : billing.renews ? (
              <p className="text-label-secondary">
                Cancellation requested. Your plan ends on {onDay(billing.cancel_at)} and will not
                renew.
              </p>
            ) : (
              <p className="text-label-secondary">
                Your plan was paid once and does not renew, so there is nothing to cancel. It runs
                until {onDay(billing.ends_at)}.
              </p>
            )}
          </CardBody>
        </Card>
      ) : null}

      {live && plan !== null ? (
        <Card>
          <CardHeader
            title="Changing plan"
            headingLevel={2}
            description="To move between Basic and Premium, or to another term, contact support."
            actions={
              <Button asChild variant="gray">
                <a
                  href={`mailto:${billing.support_email}?subject=${encodeURIComponent("Plan change")}`}
                >
                  Contact support
                </a>
              </Button>
            }
          />
        </Card>
      ) : null}

      {billing.payments_enabled && billing.has_billing_account ? (
        <Card>
          <CardHeader
            title="Payment details and invoices"
            headingLevel={2}
            description="Update your card and see your invoices, in Stripe's secure page."
            actions={
              <Button variant="gray" disabled={busy} onClick={() => void openPortal()}>
                Payment details and invoices
              </Button>
            }
          />
        </Card>
      ) : null}

      <Card>
        <CardHeader
          title="Export all your data"
          headingLevel={2}
          description="A zip of every record and document the company holds, ready to download here for 7 days."
          actions={
            <Button variant="gray" disabled={exportBusy} onClick={() => void requestExport()}>
              Request an export
            </Button>
          }
        />
        {latestExport && !exportNote ? (
          <CardBody>
            <ExportProgress export={latestExport} />
          </CardBody>
        ) : null}
        {exportNote ? (
          <CardBody>
            <Alert tone={exportNote.tone} title={exportNote.title}>
              {exportNote.text}
            </Alert>
          </CardBody>
        ) : null}
      </Card>

      {exportStepUp ? (
        <FormSheet
          open
          onOpenChange={(open) => {
            if (!open) {
              setExportStepUp(false);
              setPendingPlanAction(null);
              setExportStepUpProblem(null);
              setExportPassword("");
            }
          }}
          title="Confirm it is you"
          description={
            pendingPlanAction === null
              ? "Confirm your password to export the company's data."
              : "Confirm your password to change the company's plan."
          }
          onSubmit={(event) => void confirmExportPassword(event)}
          busy={exportBusy}
          problem={exportStepUpProblem}
          saveLabel="Continue"
        >
          <TextField
            label="Your password"
            type="password"
            autoComplete="current-password"
            value={exportPassword}
            onChange={(event) => setExportPassword(event.target.value)}
            required
          />
        </FormSheet>
      ) : null}
    </div>
  );
}

type DataExport = components["schemas"]["ExportOut"];

/** Where the newest export stands, with its download once it is ready. */
function ExportProgress({ export: item }: { export: DataExport }) {
  if (item.status === "queued") {
    return (
      <Alert tone="info" title="Preparing your export">
        This usually takes a few minutes. You can leave this page: the download appears here when it
        is ready.
      </Alert>
    );
  }
  if (item.status === "ready") {
    return (
      <Alert tone="success" title="Your export is ready">
        <p>Download it by {onDay(item.expires_at)}.</p>
        <Button asChild variant="gray" className="mt-3">
          <a href={`${baseUrl()}/companies/me/exports/${item.id}/download`} rel="noreferrer">
            Download the zip
          </a>
        </Button>
      </Alert>
    );
  }
  if (item.status === "failed") {
    return (
      <Alert tone="danger" title="The export did not finish">
        Request a new one. If it fails again, contact support.
      </Alert>
    );
  }
  return null;
}
