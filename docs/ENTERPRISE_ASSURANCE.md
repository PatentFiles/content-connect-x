# Connect X enterprise assurance operating model

Version: 2026-12-28. Scope: Content Connect X and Host Connect X engineering and operational controls. This records the control design and evidence workflow, not an independent attestation or a claim that production controls have been tested.

## Administrative evidence workspace
Admin > Audit readiness & evidence uses `connectx_assurance_admin`. Each platform has an independent private schema and brand-specific authorization. Every action requires an active AAL2 Auth session, a current server-side administrator assignment and an active account. Ordinary members and anonymous clients have no table access. The exposed RPC runs as invoker; its private implementation fixes its search path and independently authorizes each action.

The ledger begins with 22 control requirements and no invented evidence. Assign owners to real active administrator accounts. Evidence records hold credential-free references, SHA-256 digests, collection/expiration times, submitting actors and idempotency keys. A different authorized administrator must inspect the actual artifact and record acceptance or rejection. Evidence, reviews and audit events are append-only through application permissions and triggers; this is not immutable storage against a database superuser. Use independently administered immutable evidence storage when the examination scope requires it.

The UI calculates hashes locally without uploading file contents. Store redacted source-quality results and synthetic tests in CI. Never put customer evidence, personal documents, incident details, credentials or private penetration-test reports in public repositories or public Actions artifacts. The administrative export is a bounded metadata snapshot: at most 500 recent evidence references and 100 recent audit events, not a complete historical archive. Give auditors approved exports through a scoped private data room, not standing access to members' identity/health records or unrestricted production credentials.

## Evidence generation and change control
`npm run evidence:release` executes lint, typecheck, the repository unit suite and the production build, retaining exit codes, timestamps, commit SHA, dirty-worktree state and log hashes. It records only work actually executed. It does not claim a browser login, live payment, real identity verification or production disaster recovery was tested. `npm run test:assurance` additionally exercises authorization against disposable PostgreSQL fixtures. The real restic encryption/restoration test requires `CONNECTX_TEST_RESTIC_BINARY`; CI explicitly sets that binary rather than silently leaving the test skipped.

Release from reviewed GitHub main commits. Configure non-bypass branch rules, required checks, protected deployment environments and independent release approvals; a workflow file alone does not enable repository protections. Record the deployed frontend commit, migrations and function revisions, plus rollback evidence. Keep each platform's deployment identities and secrets separate. Prefer short-lived/OIDC credentials where supported, prohibit production credentials in public PR jobs, and record emergency changes for independent post-review. Retain dependency/secret scans, an SBOM/license inventory, remediation and independent security testing, not merely green screenshots.

## Responsibilities and examination scope
Name an executive sponsor, security owner, privacy owner, safety operator and finance/operations owner. Suggested role labels in the catalogue are responsibility assignments, not claims that those staff have been hired. Maintain actual training, joiner/mover/leaver approvals, access reviews, risk treatment, incident exercises and vendor reviews. Authors cannot approve their own evidence; another appropriately authorized reviewer is required.

Prepare a system description covering services, infrastructure, software, people, procedures, data, subprocessors, commitments and boundaries. Agree the examination scope and operating period with an independent CPA. SOC 2 is not blanket legal approval. SOC 1, SOC 2 and SOC 3 are not three mandatory sequential audits. Type 1 is a point-in-time examination; Type 2 addresses operation over a specified period. Acquisition and procurement requirements should inform the scope. The October 2026 AICPA modernization proposal is not treated as already adopted. Catalogue mappings are illustrative family mappings to the existing criteria, not a substitute for the auditor's mapping or licensed standards.

## Three-product architecture and acquisition readiness
Keep authentication issuers, databases, storage, merchant accounts, runtime credentials, consent records, recovery keys and deployment boundaries separate for each product. A future parent corporation can own common engineering/security policies without pooling sensitive customer data. Shared code must not imply a shared service-role key or email-equality account linking. Future federation needs an explicit audience-bound identity protocol and documented sharing permissions. Common ownership does not authorize copying government IDs, health records or creator content into a new service.

Fans Connect X needs a new threat model, data-flow inventory and legal/payment applicability assessment before launch. Adult-content distribution, subscriptions/tips, creator payouts, moderation, age assurance, producer-record duties, tax and content rights cannot inherit approval from today's networking and venue marketplaces. Review each new processing purpose and market before enabling it.

Maintain corporate and cap-table records, employee/contractor IP assignments, open-source licensing, material contracts and change-of-control provisions, vendor DPAs, domain/brand ownership, risk decisions, incident/remediation history, security reports, financial reconciliation and transition/export plans. Record actual documents and owners in a restricted buyer data room. An architecture alone cannot satisfy every buyer or guarantee an acquisition.

## Privacy and regulatory applicability register
For each requirement, record jurisdiction, processing activity, threshold/applicability decision, effective date, accountable owner, control mapping, evidence and review date. California is a useful design baseline, not the strictest rule for every category. Assess CCPA/CPRA and CalOPPA separately. The CPPA's 2026 risk-assessment/cybersecurity/ADMT regulations have their own scope and phased deadlines. Evaluate Illinois BIPA for biometric processing and Washington consumer-health rules for testing/health data even when HIPAA does not apply. Uploading a medical document does not by itself establish HIPAA-covered-entity status.

Use separate handling rules for raw ID images, biometric templates, age-verification attestations, health documents, contracts, identifiers and security logs. Purpose limitations, written notices/releases, deletion schedules, backups and narrowly scoped holds must match actual operation. A generic fraud concern does not authorize indefinite retention of every biometric record. Production evidence must not be copied into ordinary test environments.

Commercial-email controls include sender identity, postal address, accurate headers/subjects, opt-out processing and centralized suppression. Classify messages by primary purpose rather than adding promotional unsubscribe language to every security email. Keep campaigns disabled until sender details, consent sources, provider configuration and suppression are verified. Privacy, terms, biometric notices and billing language require actual operator details and real processing/provider decisions; removing the word 'draft' does not supply those facts.

Maintain copyright/NCII/child-safety procedures, staffed reporting/escalation, versioned agreements, enforcement records and appeal handling. Assess adult-industry, consumer-billing, health, biometric, breach-notification, accessibility and international obligations for the actual services and markets. SOC 2, legal compliance, merchant approval and content-law duties remain separate workstreams.

## Deployment and recovery gate
Apply the new migration separately to the correct project, then test live MFA/member/admin authorization. Production project access was denied during implementation; local SQL fixtures do not establish that the new schema exists live. Publish the frontend with its matching backend. An unavailable RPC shows control requirements without inventing successful operational evidence.

See `ops/RECOVERY_ARCHITECTURE.md` for source-only, synthetic-file and full-production recovery boundaries. Approve RPO/RTO, separate key escrow, retention and delivery before scheduling production backups. ChatGPT's Google Drive connection does not authorize an independent unattended runner.

## Primary references
- https://www.aicpa-cima.com/resources/download/get-description-criteria-for-your-organizations-soc-2-r-report
- https://www.aicpa-cima.com/news/article/aicpa-proposes-update-of-soc-2-r-trust-services-criteria-to-enhance-the-relevance-usability-and-value-of-cpas-reports
- https://www.cppa.ca.gov/regulations/ccpa_updates.html
- https://www.ilga.gov/legislation/ilcs/fulltext?DocName=074000140K15
- https://www.atg.wa.gov/protecting-washingtonians-personal-health-data-and-privacy
- https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business
- https://supabase.com/docs/guides/platform/backups

## Schema contract drift
The backend source contract retains the original November 21 production snapshot unchanged. Reviewed November/December source additions are hash- and DDL-checked separately; the report explicitly sets production_schema_verified=false. The isolated migration replay executes the actual SQL independently. Neither source validation nor a replay of empty/synthetic data establishes that production has those migrations.
