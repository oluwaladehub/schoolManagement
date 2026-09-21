# Fresh Wesley backend — 2026/2027, Term 1

## Status and boundaries

The migrations and admin integration are implemented in this workspace. On 2026-09-03, the linked school project was verified to match the admin environment and already had migrations 001–009 applied; migration 010 (private student/staff photos) was then applied successfully. Per the user's direction, no local PostgreSQL/PGlite environment was installed and database migrations, policies, concurrency and financial calculations have not been runtime-tested. Passing frontend checks is not evidence that the database is launch-ready.

The `secetary` portal has a shared API/synchronization adapter, assigned-email sign-in and a student photo screen. Its other operational screens remain deferred. See [PHOTOS.md](PHOTOS.md) for the photo workflow. Student/teacher portal UI is also deferred. Both staff portals must use one new Supabase project. Leave the old Wesley project, workbook, Word document and all old records unchanged.

## Configure the confirmed NEW Supabase project

1. Confirm the new project reference and URL. Do not link to the old Wesley project.
2. In Supabase Auth settings, disable public signup. Disable unused identity providers. Set a minimum password length of 12 and appropriate rate limits. Configure SMTP for admin recovery, the actual admin site URL and its `/reset-password` redirect. Local config uses port 5174; hosting settings must match the deployed origin.
3. Review migrations in chronological order (`202609020001` through `202609030009`). They seed school configuration, classes, communities, scholarship programme identities and draft rates only—no pupils, receipts, results or passwords. The initial active period is 2026/2027 Term 1, Model B, **unapproved**. Apply only migrations not already recorded as applied. Migration `008` supersedes sponsor-money accounting while retaining scholarship rules; `009` adds saved school settings, a period archive and previous-term leaders.
4. After confirming the target, use `npx supabase link --project-ref YOUR_NEW_PROJECT_REF`, inspect `npx supabase db push --dry-run`, then apply with `npx supabase db push`. These commands have not been run by the agent. Alternatively apply the ordered migrations in the new project's SQL editor, retaining migration history consistently.
5. Deploy `account-management` using `npx supabase functions deploy account-management`. Keep JWT verification enabled. It also validates the caller with Auth and checks an active admin profile before using server privileges.
6. Set the Edge Function secret `ALLOWED_ORIGINS` to a comma-separated list of exact approved admin origins (no paths). The Supabase-hosted runtime supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`; never put service credentials in Vite variables, client code or version control.
7. Copy the public-only `.env.example` to `.env.local` in `admin` and `secetary`. Set the SAME new project URL and publishable key. Do not copy any old project environment file. Restart Vite after configuring.

## Create the first administrator in the Supabase dashboard

After applying the schema, open Authentication → Users → Add user and create the admin email/password. Confirm the email so the account can sign in. Do not edit `auth.users` directly with SQL.

Copy that user's UUID. In Table Editor → `public.profiles`, insert a row with that exact UUID as `id`, `role = admin`, the administrator's `display_name` and `email`, and `is_active = true`. An Auth user alone does not grant admin permissions. Do not store the password in this profile or in user-editable metadata. This trusted dashboard setup is the selected workflow; the optional server bootstrap script is not required.

## Academic workspace

- Teachers: add/edit staff profiles, date of birth and active/teaching status; assignments follow the viewed term. Staff ages derive from birth dates, never from student rollovers. Account creation/reset stays in Accounts.
- Classes: view enrolled pupils, capacity, lead teacher and fee reference. Change active-term settings without editing the fixed promotion ladder. Lead-teacher designation does not grant subject access; use explicit subject assignments.
- Subjects: create class-specific curriculum from the active term. New subjects do not appear in past terms. Unused current-term names can be edited; used names/classes are protected. Assign/revoke teachers for the active term with audit history. Historical assignments remain visible.
- Results: enter CA (0–40), exam (0–60), save drafts or publish, and browse paginated history. Zero is a real score; missing scores stay missing. Historical corrections require an admin reason. Concurrent edits are rejected rather than silently overwritten.
- Reports: selected-term financial totals and class coverage/published-score averages. Partial averages are not rankings. No fabricated sample subjects or results are inserted.

Class settings and teacher assignments are term-specific and are not automatically copied to a newly declared period. Review them each term. Curriculum remains available from its introduction onward. These changes do not copy payments/results or alter financial rollover logic.

## Opening review

- Settings → School details saves the school name, motto, contact email/phone and address through an audited, admin-only version-checked RPC. Details are shared with secretary; changing contact email does not change any login identifier. The school name appears in the signed-in admin workspace; the public login page retains its fixed branding.
- Settings → Academic setup reuses the reviewed term/session declaration workflow and provides paginated access to historic records. Switching historical views never declares a new term. No destructive reset or reverse declaration is provided.
- Settings → Account & security requests recovery for the signed-in Auth email, with errors surfaced. Supabase SMTP and the `/reset-password` allowlist must be configured; successful API acceptance does not prove email delivery.
- The dashboard's top three are global school leaders from the immediately previous closed term relative to the **active** term, even while browsing other historical metrics. The opening term has no previous data. Term 1 of a later session uses the previous session's Term 3. Only students active in that previous term with all curriculum scores published qualify; averages use those curriculum subjects only. Equal unrounded averages share rank, then admission number and ID provide deterministic selection of three rows. Historical corrections invalidate the ranking. No fake winners or partial-result ranking are used.
- The admin Payments page and its entry form are removed. Old `/manage/payments` URLs redirect to the dashboard. Payment history, balances and admin correction workflows remain; the shared payment RPC is retained for secretary operations. This does not delete receipts or revoke operational permissions.

- Log in as admin. The dashboard must be empty rather than show fabricated records.
- In Fee schedules, review all workbook-derived class rates, Model B parent contributions, lifetime registration ₦1,000, and community weights. Opening Term 1 has no graduation charge. Future Term 3 reference charges are drafts and require class-by-class review.
- Secretary-created student records can be saved before approval; billing waits. Admin can mark prior registration, repeating, Jean or a reasoned parent contribution override before a student's first bill. These are structured fields; comments are not parsed.
- Approve opening fees only after reviewing the schedule and billing preview. This bills existing active students atomically. Once approved, changes use explicit financial corrections; demographic edits never silently reprice the billing snapshot.
- Do not import old pupils, old debts, transactions or results without a separate import decision. The schema's `opening_debt` category is reserved for a future reviewed import workflow; no public import endpoint is provided.

## Financial and period rules

The ledger tracks student/parent fees, actual student/parent receipts and outstanding student debt only. Amounts use PostgreSQL NUMERIC and deterministic kobo rounding. Scholarship rules determine the student's payable tuition; the system does not create sponsor bills, sponsor balances or scholarship-money receipts. Model A uses community percentages, Model B uses the eligible class's fixed parent contribution, and eligible Jean students owe zero tuition. Class/repeater restrictions, no-support restrictions, approved overrides, registration and Term 3 graduation charges still apply.

The `sponsors` and `community_sponsor_rates` catalogue names remain for rule compatibility, not money tracking. New approved billing snapshots keep tuition, payable contribution and the rule inputs, not sponsor monetary allocations. Migration `008` preserves any legacy sponsor financial rows and historical audit entries without deleting or converting them to student debt. New sponsor charges/receipts are blocked by database constraints and RPCs. Legacy sponsor records are excluded from dashboard, reports, student history and declarations; any future archival/deletion decision requires separate approval.

Registration has a lifetime unique index. Unpaid amounts remain on their source charges, not duplicated carry-forward invoices. Payment requests serialize under `school_state` row locking and reject overpayment. Same-key retries return the original receipt; different payloads under the same key are rejected. Dashboard payments are net student receipts less reversals posted in the selected period.

Academic periods are sequential. Prepare the next draft, review and approve fees, review promotions/repeaters/Jean/overrides, calculate the preview, then confirm. Preview tokens include the school's revision and reviewed exceptions. A changed school state requires a new preview. New sessions increment only continuing enrolled school ages, promote or retain as reviewed and graduate final-class students. No payments/results are copied and no old data is deleted.

Reversals preserve entire student receipts and allocations. Charge adjustments preserve originals and require a reason; an adjustment cannot reduce a charge below its allocated paid amount. Student tuition corrections are checked against the original billing snapshot and scholarship restrictions without creating sponsor-side accounting. Reverse affected student receipts first if a correction would overpay a charge. This is not a general gross-tuition repricing interface. Historical charge corrections are reflected in historical and current balance views; cash reversals are posted to the currently active term. Audit events retain correction details. Operational historic enrolments retain class, age, community and status; current guardian/contact information is shown separately.

## Verification before real collections

Requested development checks: `npm run build`, `npm run lint`, `npx tsc -b --pretty false` in `admin`; repeat in `secetary` after adapter changes. `node --test tests/academics.test.mjs tests/shared-service.test.mjs tests/settings.test.mjs` checks grading, settings input validation, shared client contracts and mocked responses—not SQL ranking, RLS, actual saves/email delivery or real Realtime reconnection. `admin/node_modules/.bin/tsc -p tsconfig.functions.json --pretty false` type-checks the Edge Function against the installed SDK, not a deployed runtime.

Database checks are deferred, not passed: admin/secretary role-denial tests; direct DML denial; Model A/B, exact 80:10, Jean/repeater/override cases; lifetime registration after return; ₦4,000 less ₦3,800 leaving ₦200 through repeated rollovers; concurrent overpayment and declaration retries; age/class/graduation history; closed-term corrections; Realtime reconnect and >1,000 actual records. Use a disposable hosted development project for destructive test scenarios, never real school records.

Supabase default function privileges vary by project. The migrations explicitly restrict function execution and keep privileged helpers inaccessible to browsers, following [Supabase function security guidance](https://supabase.com/docs/guides/database/functions). Role checks are not delegated to hidden frontend buttons. See [authenticated Edge Function guidance](https://supabase.com/docs/guides/functions/auth) for the JWT setup.
