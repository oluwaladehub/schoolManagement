# Student and staff pictures

Migration `202609030010_profile_photos.sql` adds optional current portraits without changing enrollment history. It creates two private Supabase Storage buckets, `student-photos` and `staff-photos`, limited to JPEG, PNG and WebP files up to 5 MB.

Active admins and secretaries can view and upload pictures. Anonymous, student, teacher and inactive accounts cannot call the portrait RPCs or read the buckets. Both portals must use the same Supabase project. No service key belongs in either frontend.

## Workflow

- Admin → Subjects separates the current page of subjects into bordered class sections in the school’s class order. Search, class filters and pagination remain available.
- Admin → Teachers & staff shows portraits beside names. Open a staff record to upload a picture. Creating staff first saves the record, then offers an optional picture step with a Done button.
- Admin → Students shows a picture/camera column. Open the student row to view or replace the picture.
- Secretary → Students & pictures provides assigned-email sign-in, student search, class filtering, pagination and a camera button for each existing student. Choose a file and press Save picture. This focused screen does not implement the remaining secretary operations.
- Admin → Accounts offers Generate password on both creation and reset. Credentials use Web Crypto, contain 16 characters including upper/lowercase, digits and symbols, and remain in component memory only. Generation does not create or reset an account until the existing form is submitted.

## Storage and synchronization

Objects use `<record UUID>/<uploader UUID>/<random UUID>.<extension>` paths. Linking an uploaded object to a student/staff record uses a role-checked RPC with a compare-and-set check against the previous photo path. Objects are immutable, so concurrent uploads cannot overwrite each other’s bytes. A conflicting save asks the user to refresh.

The saved photo path belongs to the shared student/staff record. The save audits the change and increments `school_state.revision`. Existing Realtime subscriptions, focus refresh and 30-second fallback polling refresh both portals. Views obtain one-hour signed URLs; regular refresh renews them. Photos do not change the demographic concurrency timestamp, so uploading a photo does not invalidate an otherwise unchanged staff details form.

Previous versions and uploads that could not be linked are retained privately. Clean up only unreferenced objects through the Storage API during trusted maintenance; do not delete storage metadata directly. In particular, a network error during the linking RPC does not prove that it failed to commit.

## Verification

`node --test tests/photos-password.test.mjs tests/shared-service.test.mjs tests/academics.test.mjs tests/settings.test.mjs` covers password requirements, file validation, signed-link errors, immutable upload paths, failed uploads and conflict propagation, plus the existing shared behavior. These use mocked transports, not live role or upload tests.

Build and lint both `admin` and `secetary`. For acceptance with school accounts, upload a consenting student/staff portrait, verify admin sees it from a separate signed-in session, replace it, and confirm anonymous/inactive/student/teacher access is denied. Avoid fabricating pupils or changing real pictures solely for tests.
