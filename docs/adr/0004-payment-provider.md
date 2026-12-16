# ADR 0004: Payment provider

Status: proposed · Date: 2026-12-16

## Decision (pending school confirmation)

Paystack behind a `PaymentProvider` interface (`initialize`, `verify`, `parseWebhook`).
Sandbox first; live keys only after the Phase 4 gate. The interface allows a second
provider without schema changes.

## Open items for the school owner

- Ghana Mobile Money coverage, fees and settlement times.
- Whether the school already has a Paystack account.
- Receipt format and real fee structures (needed before Phase 4 billing work).
