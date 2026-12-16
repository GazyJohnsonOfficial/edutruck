# ADR 0003: Authentication

Status: accepted · Date: 2026-12-16

## Decision

Supabase Auth for everything, with different policies per user kind:

- **Staff**: email + password (min 12 chars, sign-ups disabled — invite only), TOTP MFA.
  Sensitive permissions additionally require `aal2`, enforced inside `app.has_permission()`.
- **Parents (guardians)**: phone OTP (+233 only) via `auth.signInWithOtp({shouldCreateUser:false})`
  and the Send SMS hook. Guardian auth users are provisioned by an Edge Function when a
  school registers the phone. Long-lived sessions; fresh OTP for sensitive actions.
- **Platform admins**: separate app, separate table (`platform_admins`, Phase 12), mandatory MFA.

## Consequences

- Invite flow: Edge Function `invite-user` creates the auth user, then `invite_user()` RPC
  creates profile + membership + roles + outbox email.
- `accept_invite()` RPC activates the membership after the user sets a password.
