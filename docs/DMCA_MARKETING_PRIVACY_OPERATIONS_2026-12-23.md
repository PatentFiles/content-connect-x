# Copyright, marketing and privacy launch runbook (2026-12-23)

## Implemented (source control)
- Staff-reviewed copyright report, explicit notice and counter-notice intake.
- Private case review with MFA + reviewer claim, audit trail, media takedown, counter-notice holding period, qualified court-action blocking, permitted restoration, confirmed infringement strikes and appeal/reversal.
- CCX uses the existing trust intake and `member_media_assets`. HCX uses independent `hc_copyright_cases` and `hc_property_media` and must **not** point to the CCX Supabase database.
- A distinct marketing-email service: business operator configuration, documented adult opt-in, suppression, one-click unsubscribe, audited campaigns, queue leases, and limited retries. No promotional send until explicitly enabled.
- Static regression gates for hosted Google fonts, replay software and privacy preferences. Existing app CSS specifies system font fallbacks and no remote Google Fonts URLs were identified.
- Vulnerable lockfile transitive versions have been updated; verify `npm audit` in CI.

## Before deploying
1. Run the **complete** isolated Supabase migration replay and applicable automated tests. These are substantive database changes; production DB credentials are never required for a pull-request regression.
2. Review all migration clauses, grants and SECURITY DEFINER boundaries with the Supabase security advisor and counsel. Do not deploy an Edge function before its migrations. The marketing worker is off until operational prerequisites are met.
3. CCX: Deploy new copyright RPCs and the updated media-gateway together. Verify that held images are not exposed to an asset owner, other members, reposts, public cache or signed URLs.
4. HCX: Deploy the standalone `hc-copyright` function and property-media migration **only** on the separate HCX Supabase project. Configure `verify_jwt=false` for anonymous intake; this does not permit anonymous staff actions.
5. Confirm that report intake and administrator access are actually activated by an approved operator; an unstaffed report form must remain closed. Confirm both platforms' admin MFA and copyright review coverage.
6. Provision a production-suitable approved email provider and a randomly generated `MARKETING_WORKER_TOKEN` (never committed or sent to browsers) plus `RESEND_API_KEY` using the server secrets manager. Scheduler invokes `platform-marketing-worker` with header `x-marketing-worker-key` only over HTTPS. Set an approved authenticated domain for the sender.
7. Inside the administrator marketing controls, enter the actual legal entity, valid postal address, approved marketing sender; record **auditable** and **verified-adult** opted-in contacts and exact consent source; approve a campaign; activate sending only after review. Never auto-import all signed-up users or assume a waitlist is lawfully opted in.
8. Test the `platform-marketing-optout` endpoint with a synthetic contact: GET renders confirmation and does NOT change suppression; browser POST and RFC 8058 List-Unsubscribe-Post suppress the contact without login; queued messages must be skipped; repeat opt-out remains idempotent; suppression overrides every future campaign.
9. Test birthday declaration mismatch, access restriction, legal holds, retention/deletion, notice/counter-notice, and simultaneous queued jobs with synthetic fixtures.
10. Review staging browser security headers, no third-party font connections and no session replay/keystroke-recording network traffic across public, signup, checkout, member and admin pages.

## External business/operator tasks (not completed by repository code)
- Register the legal business and obtain EIN as applicable; configure actual entity and customer support addresses.
- Register the DMCA designated agent with the U.S. Copyright Office at https://www.copyright.gov/dmca-directory/ and provide validated contact details for the applicable entity, DBAs and domains. Registration must be renewed within applicable cycles.
- Appoint an individual or organization to **actually receive and handle** DMCA notifications and counter-notices; review each for legal completeness and notify affected uploaders/claimants with appropriate records. Current workflows record those actions but **do not automatically email rights parties**.
- Arrange qualified counsel review of copyright safe-harbor prerequisites, repeat-infringer policy, biometric privacy, adult-industry 2257/2257A applicability, NCII/child-safety reporting, state and country laws, marketing laws, payment terms and evidence preservation.
- Confirm postal address, sending domain, transactional versus promotional message separation, consent records, and the adult-industry suitability of the email provider.
- The system cannot guarantee complete removal of already downloaded or externally hosted copies, or undo signed URLs issued before takedown until they expire.

## Engineering constraints and known limitations
- A report is an allegation, not proof. Takedown and confirmed strikes require an assigned MFA-authenticated staff decision; reviewers must apply the statute and established internal policy.
- The 10-business-day automated timestamp excludes weekends only. Counsel must account for holidays, actual claimant notification, valid counter-notice jurisdiction, statutory restoration window and a qualifying court action.
- Staff statements that a claimant was notified are logged but do not themselves send an email. Never claim a notice was delivered without independent delivery confirmation.
- A confirmed-strike threshold restricts repeat infringers, but final termination, appeal, notices and circumstances require operational review.
- This branch is not a legal opinion, government registration, production deployment or certification. Separate independent DB secrets and a fully green CI are prerequisites to a safe launch.
