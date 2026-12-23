# Compliance hardening — 2026-12-23

**Status:** Review branch; not certified, deployed or legal-approved.

## Implemented in this branch

1. **Registration age declaration:** React signup requires a full ISO date of birth and an affirmative adult/accuracy acknowledgement. A Supabase Auth insert trigger records the original DOB in a private, read-only-to-members table. The frontend check is not a substitute for the server-side identity gate.
2. **ID consistency:** The existing first-party ID document, facial comparison and liveness verification remains the authoritative age/identity check. New verification starts require the original signup declaration. A document DOB that differs from that original declaration cannot automatically approve verification and must be reviewed; errors and fraud are not treated as synonymous.
3. **Recurring renewal disclosure:** The actual selected membership price, period, automatic-renewal/cancellation terms and affirmative checkbox are displayed immediately adjacent to the checkout action. CCX prepaid terms remain explicitly nonrenewing; Host's current offer is a 30-day rebill.
4. **Checkout consent evidence:** Checkout Edge Functions require an explicit terms-versioned acceptance and preserve the *server-priced* amount, billing mode, period, currency, user, nonce and acceptance timestamp before returning a CCBill hosted-checkout URL. Processor checkout and independent payment confirmation remain mandatory.
5. **Draft policy additions:** Public privacy and terms pages disclose age/identity checks, mismatch handling, restricted evidence preservation and disclosure only under legally applicable procedures; subject to counsel and operator sign-off.

## Deployment dependencies, in order

- Review and test database migrations before deploying the associated UI and Edge Functions. Existing accounts lacking an original signup declaration **cannot start new identity verification** without a separately controlled remediation. Do not fabricate/backfill dates of birth from guesses or self-attestations after the fact.
- Evaluate the interaction with any shared Supabase Auth environment and verify that the auth.users insert trigger works with every enabled registration route (including SSO and invitations). Never rely on frontend checks alone.
- Run complete repository lint, typecheck, offline tests, targeted IDV regression tests, payment-provider integration tests and browser signup/checkout tests. Inspect PR CI status before merging. Verify DB constraints and restricted access with disposable fixture data.
- Review approved billing wording and subscription cancellation methods for each launch jurisdiction. Merchant terms, receipts, applicable reminder notices and actual processor settlement require operational confirmation.
- Finalize operator legal entity, support contact, policies, biometric notices, retention/destruction rules, legal-hold authorization, governing jurisdiction and consent-version evidence with qualified counsel.
- Stage deployment and complete verified underage/DOB mismatch/IDV review/payment consent/cancellation tests before enabling public access.

## Other six-point audit items not completed by this change

- **Fonts:** Current code references Inter with fallback fonts and the inspected index pages do not contain Google Fonts links; no font binary assets were found in either repository. Verify built bundles and network traffic before concluding self-hosting is required; if remote font resources exist, deploy locally licensed files without changing visual design.
- **Session replay:** Existing product policy says replay and advertising pixels are not active; inspect production dependencies and network activity to confirm and keep replay disabled. Security session logs are not session replay.
- **Marketing email:** The existing member email worker provides neutral transactional notifications, not a compliant promotional-mail workflow. Do not start marketing campaigns until a valid postal address, unsubscribe endpoint, centralized suppression, consent/source records and testing are live. Do not add marketing unsubscribe language indiscriminately to security messages.
- **DMCA:** Publishing a copyright reporting route does not register a designated agent. The operator must file with the U.S. Copyright Office and publicly identify the agent, then maintain takedown, counter-notice and repeat-infringer procedures. Filing and ongoing legal conditions are external to GitHub.
- **Higher-risk adult-industry compliance:** review U.S. 2257/2257A applicability, privacy/biometric laws, state age laws, child safety, NCII reporting, lawful evidence preservation, payment-provider approval, and property-host responsibilities.

## Design limitations to address before production

- The signup declaration is immutable and private to prevent users editing it to match another person's ID. Genuine registration errors, legal name changes, and users who existed before the new table need documented, staff-controlled correction and re-verification pathways.
- A browser checkbox and a self-reported date are not proof of age. The ID verification engine must approve the actual ID owner before protected access is granted.
- The exact checkout acceptance record is not a substitute for CCBill's terms/payment receipt or state-specific renewal requirements.
- No compliance certification, law-enforcement disclosure, DMCA filing or external marketing send was performed as part of this branch.
