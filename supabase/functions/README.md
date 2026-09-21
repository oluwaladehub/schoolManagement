# Edge Functions

`account-management` creates and resets assigned student, teacher and secretary logins. Browser applications must never receive a secret or service-role key.

Before deploying it, set `ALLOWED_ORIGINS` to the exact comma-separated admin origins, without trailing slashes. `http://localhost:5174` and `http://127.0.0.1:5174` are different origins; include each one that is actually used, together with the deployed admin origin.

The browser sends both the project publishable key and the signed-in admin's access token. The function handles CORS preflight, validates the access token, then independently requires an active admin profile before using its server credential.
