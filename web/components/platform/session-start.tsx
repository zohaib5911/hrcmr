"use client";

import { useState, type FormEvent } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { createApiClient } from "@/lib/api/client";
import { baseUrl, ensureCsrfCookie } from "@/lib/auth/request";
import { safeNextPath } from "@/lib/platform/session";

export type StartResult = { ok: true } | { ok: false; code: string };

/**
 * Starts the platform session from the browser (C3.1.2). The API's Set-Cookie then lands on this
 * admin host, and the API sees the admin's own address and user agent (the network rule and the
 * audit row). It uses its own client, without the shared enrolment redirect: a refusal must reach
 * the refusal page, not the set-up screen, which does not exist on the admin host.
 */
export async function startFromBrowser(accessKey: string): Promise<StartResult> {
  try {
    await ensureCsrfCookie();
    const client = createApiClient({ baseUrl: baseUrl() });
    const { response, error } = await client.POST("/auth/platform-session", {
      body: { access_key: accessKey },
    });
    if (response.ok) return { ok: true };
    return { ok: false, code: errorCode(error) };
  } catch {
    return { ok: false, code: "UNREACHABLE" };
  }
}

/**
 * Confirms it is the admin again (POST /auth/step-up with an authenticator or recovery code). The
 * platform session needs one from the last 10 minutes, so a stolen tenant session cannot open the
 * admin site by itself (O6.1.7).
 */
export async function stepUpFromBrowser(code: string): Promise<StartResult> {
  try {
    await ensureCsrfCookie();
    const client = createApiClient({ baseUrl: baseUrl() });
    const { response, error } = await client.POST("/auth/step-up", { body: { code } });
    if (response.ok) return { ok: true };
    return { ok: false, code: errorCode(error) };
  } catch {
    return { ok: false, code: "UNREACHABLE" };
  }
}

function errorCode(error: unknown): string {
  const code = (error as { error?: { code?: unknown } } | undefined)?.error?.code;
  return typeof code === "string" ? code : "UNKNOWN";
}

function goTo(path: string): void {
  window.location.replace(path);
}

/** Refusals the admin can fix on this screen; anything else goes to the refusal page. */
const KEY_ERRORS: Record<string, string> = {
  ADMIN_KEY_WRONG: "That access key is not right.",
  ADMIN_KEY_REQUIRED: "Enter the admin access key.",
};

/**
 * Asks for the admin site's access key (OWN-5), starts the platform session with it, then goes on
 * to `next` (checked again here), or to the refusal page with the reason. When the API asks for a
 * fresh step-up, the admin enters an authenticator code too, and the key is sent again with it.
 * The key lives only in this form's state; it is never stored in the browser.
 */
export function SessionStart({
  next,
  run = startFromBrowser,
  stepUp = stepUpFromBrowser,
  navigate = goTo,
}: {
  next: string;
  run?: (accessKey: string) => Promise<StartResult>;
  stepUp?: (code: string) => Promise<StartResult>;
  navigate?: (path: string) => void;
}) {
  const [accessKey, setAccessKey] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function start(key: string) {
    const result = await run(key);
    if (result.ok) {
      navigate(safeNextPath(next));
      return;
    }
    setBusy(false);
    if (result.code === "STEP_UP_REQUIRED") {
      setConfirming(true);
    } else if (result.code in KEY_ERRORS) {
      setConfirming(false);
      setAccessKey("");
      setProblem(KEY_ERRORS[result.code] ?? null);
    } else {
      navigate(`/session-required?code=${encodeURIComponent(result.code)}`);
    }
  }

  async function submitKey(event: FormEvent) {
    event.preventDefault();
    if (!accessKey) {
      setProblem(KEY_ERRORS.ADMIN_KEY_REQUIRED ?? null);
      return;
    }
    setBusy(true);
    setProblem(null);
    await start(accessKey);
  }

  async function confirm(event: FormEvent) {
    event.preventDefault();
    const entered = code.replace(/\s+/g, "");
    if (!entered) return;
    setBusy(true);
    setProblem(null);
    const confirmed = await stepUp(entered);
    if (!confirmed.ok) {
      setBusy(false);
      setCode("");
      if (confirmed.code === "UNAUTHENTICATED") {
        navigate("/session-required?code=UNAUTHENTICATED");
      } else setProblem("That code did not work. Try again.");
      return;
    }
    await start(accessKey);
  }

  if (confirming) {
    return (
      <form onSubmit={confirm} noValidate className="mt-4 flex flex-col gap-4">
        <p className="text-body">
          Confirm it is you to open the admin site. Enter the code from your authenticator app.
        </p>
        {problem ? <Alert tone="danger" title={problem} /> : null}
        <TextField
          label="Code"
          name="code"
          autoComplete="one-time-code"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus
          value={code}
          onChange={(event) => setCode(event.target.value)}
          hint="The 6 digits from your app, or one of your recovery codes."
        />
        <Button type="submit" size="lg" loading={busy}>
          Continue
        </Button>
      </form>
    );
  }

  return (
    <form onSubmit={submitKey} noValidate className="mt-4 flex flex-col gap-4">
      <p className="text-body">
        The admin site is locked. Enter its access key to open a platform session.
      </p>
      {problem ? <Alert tone="danger" title={problem} /> : null}
      <TextField
        label="Admin access key"
        name="access_key"
        type="password"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        autoFocus
        value={accessKey}
        onChange={(event) => setAccessKey(event.target.value)}
        hint="At least 18 characters. Ask the owner if you do not have it."
      />
      <Button type="submit" size="lg" loading={busy}>
        Open the admin site
      </Button>
    </form>
  );
}
