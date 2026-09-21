# Shared Supabase backend

This is the shared backend for the standalone school portals. Fresh migrations, account-management Edge Functions and the connected admin UI are implemented locally. The linked school project has migrations 001–010 applied; migration 010 adds shared private photo buckets. Edge Function deployment was not checked in the photo update. Start with [ROLLOUT.md](ROLLOUT.md).

Access boundaries:

- Public: no school records or public signup.
- Student: the signed-in student's own records and published results.
- Teacher: assigned classes, subjects, students, and result workflows.
- Secretary: operational students, guardians and staff; current-term results and payment recording. No account provisioning, fee-rate changes, overrides, closed-term corrections, deletion or period declarations.
- Admin: full management, permissions, settings, audits, and academic-period control.

Admin now includes Teachers, Classes, Subjects, Results and Reports. Both staff portals share the contracts and invalidation tables under `shared`; secretary now has sign-in and a student picture screen; its other operations remain deferred. Academic assignments and class settings belong to a term. Staff contact details remain current. Subjects are introduced from a specific term and used historical names cannot be changed.

No old Wesley students, receipts or results are imported. The original folder and supplied documents remain unchanged. Local PostgreSQL/browser tests are deliberately not run; frontend checks do not establish database correctness.

Financial scope is student/parent fees, payments and debt only. Scholarship/community/Jean rules determine the payable tuition; no new sponsor receivables, balances or funding receipts are tracked. Apply migration `202609030008_student_fee_accounting.sql` after the earlier migrations. Existing legacy records, if present, remain preserved but are excluded from these financial views.
