# Leftover — work parked because the owner can't supply something yet

Agents: do **not** block on these. Carry on with `micro_plan.md`. Pick an item up only when the owner says the
missing thing now exists (e.g. keys are in `.env`). Every item must be done before Phase 23 (deployment/launch).
Tick an item (`### [x]`) with its commit when done.

### [ ] L4 · B · On hold by the owner (2026-12-02): data-source watches
Parked by the owner while the look, plans and encryption land. Keep the backend simple and fast.
- **SOC weekly auto-update watch:** check the Home Office SOC/going-rate tables weekly; on a change, load the new table beside the old one and keep both, dated, so a past CoS keeps the rule it was issued under.
- **Admin alerts for the watches:** the rules, sponsor register and SOC watches post an alert to the platform admin when they change or fail, instead of failing quietly.
- **Register shrink guard:** refuse a sponsor-register download that is much smaller than the last good one (a cut file or a site error), keep the last good copy and alert the admin.
- **Haiku test for SOC ranking:** measure Claude Haiku against the current job-title ranking on a fixed set of titles before switching models; only when `ANTHROPIC_API_KEY` is set.
- **National minimum wage yearly check:** each April, alert the admin to confirm the new NMW/NLW rates are loaded.
- **Done when:** each watch runs on the worker schedule, has tests with a recorded fixture, and alerts the admin on change and on failure.

### [ ] L5 · B · On hold by the owner (2026-12-02): billing follow-ups
- **Basic to Premium self-serve upgrade:** a company on Basic monthly can move to any Premium plan from the billing page, with Stripe proration for monthly and the unused Basic days credited for the longer terms.
- **Manual renewal reminder emails:** for the pay-once 1 and 3 year plans, email the company owner 60, 30 and 7 days before the end (needs `RESEND_API_KEY`), and show the same reminder in the app.
- **Done when:** both flows pass against Stripe test mode (see L1) and the emails are sent through the outbox.

### [ ] L3 · B · HTTPS staging CSP observation and enforcement (parked from T21.3, 2026-11-13)
- **Why parked:** T23.1/T23.3 have not provisioned the Railway/Cloudflare staging hosts. Local production-browser probes and CI scans cannot verify deployed HTTPS hydration, edge caching or third-party integrations.
- **Needs:** configured HTTPS staging web/API/admin hosts, synthetic tenant/platform accounts and provider test keys in the environment (never chat).
- **Steps:** follow `docs/runbooks/security-scans-csp.md`: isolated-browser report-only response-header observation, then remove overrides and repeat every flow under the server's already-enforced nonce CSP. Preserve production enforcement throughout.
- **Done when:** a redacted artifact records deployed commit, routes/flows, report-only observations, enforced negative/positive script probes, functional web/admin actions, Stripe/Turnstile and edge cache/nonce checks. Fix violations and record the passing real staging run before launch; no local/mocked run counts as staging evidence.

### [ ] L1 · S · Stripe test-mode E2E (parked from the P16 gate, 2026-11-08)
- **Why parked:** owner has no Stripe test keys yet. Everything else in the P16 gate is green (API 1254, web unit 786, web e2e 436, screenshots 16/16).
- **Needs:** owner puts Stripe **test** keys in `.env` (copy `.env.example`): `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, the six `STRIPE_PRICE_*` plan prices (see `deployment-requirements.txt`). Values never in chat.
- **Steps:** run `stripe listen` for the webhook secret; then test every plan (Basic and Premium monthly, Premium 1 and 3 years renewing and paid once), cancel a renewing plan (stops renewal, no refund) and repeat cancel, a paid-once plan has nothing to cancel, early renewal of a paid-once plan in its last 60 days, provider-initiated refund (charge.refunded), a lost dispute (`stripe trigger charge.dispute.created`, then close it lost: the plan ends), failed payment (grace + `payment_failed` mail), webhook replay (idempotent).
- **Also check (T16.3):** Stripe API version is not pinned — confirm the invoice payment-intent field in test mode.
- **Done when:** all five flows pass against Stripe test mode; result logged in `PROGRESS.md` under Phase 16. No mocked run counts.

### [x] L2 · S · Phase 17 screenshots (completed in C3.1.10, evidence commit 6d66e69)
- **Why parked:** the new admin screens (platform bar, admin landing, session-required, session start) need a signed-in platform admin in the browser. The e2e server has no seed for one (only `/api/v1/e2e/paid-plan`), and no browser test reaches `admin.example.test` (the host-routing spec sends API requests with a Host header). The tenant support and announcement banners need an announcement or a support session, which the same seed makes possible. Everything else in the P17 gate is green (API 1319, web unit 802, web e2e 437).
- **Needs:** an e2e-only route in `api/tests/e2e_server.py`, like `paid-plan`, that makes a signed-in user a platform admin with MFA; a browser host mapping for `admin.example.test` in `web/playwright.config.ts`; then `web/tests/e2e/phase17-screenshots.spec.ts` modelled on `phase16-screenshots.spec.ts`.
- **Update (C3.1.3, 2026-11-09):** the seed (`POST /api/v1/e2e/platform-admin`) and the admin-host mapping are done, and `web/tests/e2e/platform-admin.spec.ts` uses them. The screenshots stay open and go with C3.1.10. The admin host is plain http in these tests, so client JavaScript does not run there (STATUS, Issues); screenshots of server-rendered pages still work.
- **Steps:** capture the session-required page, the platform bar with the admin landing, the announcement banner and the support banner at 390 and 1280 px, light and dark, into `docs/screenshots/phase-17/`; run the spec with `SCREENSHOTS=1`.
- **Done when:** a screenshot exists for each screen at both widths and both schemes, the spec passes with `SCREENSHOTS=1`, and the result is logged in `PROGRESS.md` under Phase 17. No skipped checks.
- **Completed (C3.1.10, 2026-11-12; 6d66e69):** `SCREENSHOTS=1` targeted Playwright run passed all 6 tests (setup, four width/theme combinations, operations pages). All 48 PNGs are in `docs/screenshots/phase-17/`: ten admin screens and announcement/support banners at 390/1280 px, light/dark. Screenshot-only static CSS/font relay handles the local HTTP admin host; production CSP and blocked admin client scripts are unchanged. Results are also recorded in the agent bus (task branches do not edit `PROGRESS.md`).
