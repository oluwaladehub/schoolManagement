# Secretary integration contract

The folder name remains `secetary`. The portal now provides assigned-email sign-in and a paginated student photo screen. Other operational screens remain deferred.

Use the **same new Supabase project URL and publishable key as admin** in `.env.local`. No database copies, second project, synchronization jobs, or legacy Wesley credentials are needed.

Import `schoolRpc` and `watchSchoolRecords` from `src/lib/school-api.ts`. Both portals use `shared/school-contract.ts` and `shared/school-service.ts`.

- Authenticate the secretary with email/password and require an active `profiles.role = secretary` before rendering this portal.
- Read `school_context`, `student_register` (paged), `student_detail`, `student_history` (paged), and `dashboard_summary`.
- Write operational records through `save_student`, `save_guardian`, `save_teacher`, `save_subject`, `save_result` and `record_payment` only. Submit intent, never computed balances. Admission numbers are immutable uppercase alphanumeric identifiers.
- Never submit `registered_before`, `repeating`, `jean`, `parent_override`, `override_reason`, `profile_id`, roles or fee rates from secretary forms. Admin handles those protected fields.
- A student added after fee approval is billed atomically using the approved schedule. Before fee approval, enrolment is saved without billing.
- `record_payment` needs a stable UUID request key for retries of the same payment. Changing the intent requires a new key. The server rejects overpayment and allocates oldest debt first.
- Call `watchSchoolRecords` after authentication; return its cleanup from your effect. Invalidate queries without clearing filters, scroll or open records. Successful fetch timestamps and Realtime connection state are separate indicators. Poll errors must be shown as stale, not live.
- Listen for `school_state` changes and re-read context. A browsing selector never writes the active term.

RLS allows staff reads but no direct browser INSERT/UPDATE/DELETE. RPCs deny secretary account creation, overrides, fee approval, closed-term edits, reversals, deletions and declarations even if a caller bypasses the UI. Teachers/students have restricted read policies; their portals and write workflows remain deferred.
