# ADR0003 Email and password accounts

| Date | Author | Status |
| --- | --- | --- |
| 2026-12-02 | Joe J van der Walt | Accepted |

## Context

Repstack's shared sync keys are difficult to use across devices. People need an email and password login and a private workout log.

## Decision

Store accounts and revocable sessions in D1. Hash passwords with Node's native scrypt using a random salt and the OWASP N=16384, r=8, p=5 profile. Passwords must contain 12–128 characters. Normalize email addresses to lowercase.

Use random 256-bit session tokens in HttpOnly, Secure, SameSite=Strict cookies lasting 30 days. Store only token hashes in D1. Use a non-Secure cookie on local HTTP development. Check the request origin on account mutations and cookie-authenticated workout uploads. Limit authentication attempts per IP and email over 15-minute windows before password hashing.

Keep each account's workout key on the server. Require the expected account ID on workout requests to prevent older tabs from syncing into another account after a login change. Separate local workout data and sync revisions by account ID. Keep local account data after sign-out so unsynced changes can be recovered on the next sign-in.

Require login before opening the browser app. Offer an explicit import of pre-account device workouts during sign-up. Preserve the old device data and legacy bearer-key API for existing clients. Legacy bearer keys remain credentials for their original workout logs; accounts do not expose their own workout keys.

Cache the public app shell for Home Screen use while offline. After online authentication, remember the current account identity on that device so its isolated local workouts can open offline. This identity is not an authentication credential. Require a valid server session before uploading local changes, and keep local changes on the device when the session is unavailable or belongs to a different account. Signing out clears the remembered identity.

## Consequences

Apply `migrations/0002_accounts.sql` before deploying the new Functions. `task server:deploy` applies pending production migrations. No external authentication service or secret is required. Enable Node compatibility for native scrypt. Password hashing must be tested in the deployed Workers runtime; if the account request exceeds the current plan's CPU allowance, use a Workers plan with enough CPU or a managed authentication service rather than weakening the password hash.

Email addresses are login names and are not verified. Email delivery, password reset, and password changes are not implemented yet. The sign-up screen explains that a saved password is necessary. Sign-up is open to anyone; this does not restrict registration to invited users.

Private account data remains in browser storage after logout and is available to someone with access to that browser profile. Use a trusted device. The public app assets remain accessible; the server protects account data with sessions.
