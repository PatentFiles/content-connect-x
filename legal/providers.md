# Providers, Subprocessors and International Transfers

This notice describes provider roles reflected in the software architecture. It does not assert that every integration is enabled, that an unapproved merchant account exists, or that a vendor has accepted the Operator’s particular use.

## 1. Infrastructure and authentication

Supabase provides database, authentication, private-object storage and backend-function infrastructure for the separate CCX and HCX environments. Railway is used for the separately deployed first-party CCX identity-processing service. Actual processing region, contract entity, security terms, backup location and approved data categories must appear in the current operator-maintained provider register before live processing. Source code alone is not evidence of a signed data-processing agreement.

## 2. Financial and signing providers

The architecture provides for approved CCBill merchant checkout and DocuSign electronic-signature workflows. Only an enabled, independently accepted integration receives the corresponding transaction or signer information. Neither a saved API key nor a merchant account for one product authorizes another product's rentals, deposits, payouts or subscriptions. Payment processors may process information as independent controllers for fraud, tax and financial obligations; their own applicable notices are provided through the transaction.

## 3. Optional communication and analytics providers

Configured Resend email, Twilio messaging, LiveKit meeting infrastructure, Sentry sanitized diagnostics and Flagsmith interface experiments may be used only for their approved functions and permissions. Transactional email is distinct from marketing, SMS requires the applicable opt-in, and diagnostic consent does not authorize session replay or raw private-data capture. An inactive provider receives no data merely because its SDK appears in a dependency file.

## 4. Optional AI processor

An approved OpenAI API integration may process specifically authorized professional text or audio for the selected feature. API use is separate from a member's personal ChatGPT account. Inputs, retention, training restrictions, region and contractual terms must be reviewed for the actual API product and configuration; we do not promise zero retention unless the configured arrangement provides it. Identity and clinical files are excluded from general-purpose AI processing under these notices.

## 5. Maps, links and browser requests

Requested maps or linked external resources may receive network information such as IP address to deliver a requested resource. The register identifies active map/tile providers and the purpose. A link to a retailer or professional's own page may take you to an independent service. We do not infer consent to cross-context advertising or disclosure of private account records from clicking a link.

## 6. Vendor controls and changes

Before enabling a new recipient, the Operator records its identity, purpose, data categories, location, contractual role, deletion method and incident contact. Processors are bound by appropriate confidentiality, purpose limitation, security, assistance, onward-transfer and deletion obligations. We assess material provider changes, notify affected users where required and obtain fresh consent for a new purpose requiring it. You may request information about actual recipients and applicable transfer safeguards using the privacy contact. A public vendor list contains no credentials, personal records or private security architecture.
