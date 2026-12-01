# Phase 9 — Credits & Paystack payments

- `PaymentProvider` interface + `PaystackProvider` implementation (initialize transaction, verify, subscription plans). Products defined server-side only (see docs/PRD.md §5, amounts in ZAR cents).
- `/api/checkout` → Paystack authorization URL; return route `/billing/return` verifies transaction server-side then shows success animation and resumes any pending job.
- `/api/webhooks/paystack`: verify HMAC SHA512 signature, idempotent on reference, handle `charge.success`, `subscription.create`, `invoice.update`, `subscription.disable`. Credits via ledger only.
- Pro plan: monthly quota reset, priority queue flag passed to worker (route to the warm function).
- UpsellModal when 402 is returned, CreditBadge live-updating, `/pricing` page, `/account` page (plan, credits, ledger history, manage subscription, delete account + data).
- Tests: webhook replay does not double-credit; bad signature 401; price tampering impossible.

**Done when:** Paystack test-mode purchase works end to end and tests pass.
