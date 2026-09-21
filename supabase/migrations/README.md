# Migrations

Apply these fresh migrations in filename order to the confirmed **new** Supabase project only. Do not copy Wesley's old migration history or reapply migrations that are already recorded as applied.

`202609030007_academic_workspace.sql` adds staff profile fields, period-aware curriculum, class capacity/class teacher settings, audited assignment revocation, paginated academic reads and concurrency-checked result/subject editing. It extends the same admin/secretary database rather than creating a second set of records.

The linked school project already had migrations 001–009 applied. Migration 010 was applied during the photo update on 2026-09-03. This does not establish that all operational/database workflows have been runtime-tested. See `../ROLLOUT.md` for setup and verification boundaries.

`202609030008_student_fee_accounting.sql` supersedes sponsor-money tracking: scholarships remain fee rules, but new charges/receipts can only belong to students/parents. Dashboard, reports, previews and histories exclude legacy sponsor accounting. Existing records and approved student bills are not deleted or recalculated. The private `register_rows` compatibility output `sponsorDue` is a constant zero and is omitted from public student RPC responses.

`202609030009_settings_and_term_leaders.sql` adds a shared school profile with admin-only audited/version-checked saves, a paginated academic archive and a server-side previous-term top-three query. Rankings require complete published curriculum results, use the immediately preceding closed term of the active period, and resolve ties deterministically. No historical records are imported or deleted.

`202609030010_profile_photos.sql` creates private `student-photos` and `staff-photos` buckets, optional portrait paths, role-checked reads and concurrency-checked photo saves. See `../PHOTOS.md`.
