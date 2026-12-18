---
status: accepted
---

# Web-Only Manual Invoice Provisioning with Read-Only Mobile Plan Entitlement

We keep all paid-plan Invoice generation, bank-transfer instructions, Payment Proof uploads, customer "Mark as Paid" actions, and Fleet Admin payment verification strictly on the Web Portal, while the mobile application exposes only read-only `PlanEntitlement` status (free usage quota vs. active paid tier) with zero in-app payment or external-purchase UI.

## Considered Options

- **In-app bank-transfer Invoices and Payment Proof upload on mobile**: Rejected because unlocking digital app features via out-of-band bank transfers inside a mobile app violates Apple App Store Guideline 3.1.1 and Google Play's Payments Policy and triggers immediate store rejection.
- **Native Apple In-App Purchase and Google Play Billing in v1**: Deferred to avoid payment-gateway integration and store commissions while operating a manual invoice/B2B provisioning model.

## Consequences

- App Store and Google Play reviewers see only a clean read-only `PlanEntitlement` indicator with no prohibited purchase links or receipt-upload flows.
- Because the mobile app offers Google Sign-In alongside Email and Password, Apple Guideline 4.8 requires Sign in with Apple with equal visual prominence, and Apple Guideline 5.1.1(v) requires permanent in-app Account deletion.
- Phase 2 backend and Web Portal work must implement the downloadable Invoice, Payment Proof upload, and Fleet Admin verification endpoints exclusively for the web experience.
