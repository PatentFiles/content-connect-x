# Connect X recovery architecture

## Boundaries
Each platform has its own encrypted repository, runtime credentials, recovery key and access list. Content Connect X, Host Connect X and any future Fans Connect X are separate recovery and authorization domains. The holding company may manage controls without pooling member identity, health, payment or content records.

Google Drive is a secondary encrypted destination, not the only backup and not an immutable/WORM archive. Keep provider PITR and an independently administered immutable storage copy where required. A synced folder, Drive revision history, or a repository clone alone is not disaster recovery. Supabase database backups do not include Storage object bytes.

## Runner
Use the maintained restic program with the `ops/recovery-runner.mjs` wrapper. Production uses a restricted runner on an encrypted disk, never a public GitHub-hosted job with production datasets. The wrapper requires a separate high-entropy password file; protect it using a secret manager/owner-only file permissions and, on Windows, a dedicated account with NTFS ACLs. Escrow recovery keys outside Drive and outside the backup repository. Losing all keys makes recovery impossible.

The wrapper rejects overlapping source/repository/key/restore paths, symbolic links, traversal, wrong-platform snapshots, missing data and hash mismatches. Every restore uses a complete snapshot ID and a new destination. It performs `restic check --read-data`, an actual decrypt/restore, and a fresh hash/size/file-set comparison. It cannot mark production recovery complete from a file-only test. It never executes `forget`, `prune`, automatic key deletion, or a destructive production restore.

Set `CONNECTX_RECOVERY_PLATFORM` to `ccx` or `hcx`, `RESTIC_REPOSITORY` to an absolute private directory or `rclone:approved-remote:platform-folder`, and `RESTIC_PASSWORD_FILE` to the independently protected password file. Optional `CONNECTX_RESTIC_BINARY` points to the verified binary. A Drive-backed runtime requires separate restricted OAuth authorization for rclone; ChatGPT's Drive connection does not grant a scheduled runner access.

Initialize once with `CONNECTX_RECOVERY_INITIALIZE=CREATE_NEW_ENCRYPTED_REPOSITORY` and `node ops/recovery-runner.mjs init`.

Stage one immutable export in an encrypted, access-restricted directory. Add `.connectx-recovery-scope.json` containing `schema:1`, the exact `platform`, and `classification` of `production-export`, `source-code` or `synthetic-test`. Only for an actually encrypted staging volume set `CONNECTX_ENCRYPTED_STAGING_CONFIRMED=YES`. Run `node ops/recovery-runner.mjs backup ABSOLUTE_EXPORT_DIRECTORY`; keep its complete snapshot ID. Run `node ops/recovery-runner.mjs drill SNAPSHOT_ID NEW_ISOLATED_DIRECTORY` for file recovery.

## Full production recovery acceptance
Capture a database-consistent dump/PITR point, all private object bytes and bucket metadata, authentication configuration, grants/RLS/triggers, migrations and deployed function revision identifiers. Capture deletion tombstones, scoped legal holds and the separately escrowed secret/key inventory. Do not put card numbers, private keys or API secrets in general audit evidence.

Record the capture interval and any cross-system inconsistency. Database and Storage exports are not automatically atomic. Reconcile object inventories before accepting the backup. Preserve database ACLs or explicitly reconstruct and test them; `--no-privileges` is not proof of safe restoration.

Restore the database into a separately provisioned disposable PostgreSQL/Supabase environment with isolated Auth, disabled cron/email/SMS/provider webhooks, no public signup, private buckets and blocked external egress. Restore actual object bytes, not merely `storage.objects`. Replay deletion tombstones before permitting access. Test member/admin/MFA/RLS denial cases, contract hashes, signed URLs, idempotent payments, booking concurrency and application read/write. Obtain an independent reviewer and measure actual recovery point and recovery time. None of those controls are certified by a source-only or synthetic test.

Suggested engineering targets to approve: daily complete backups, provider PITR for transactions, quarterly isolated drills, and after major data-model changes. These are proposed operating targets, not a claimed SLA. Choose retention per record class, statutory requirement, processing purpose and scoped legal hold; do not keep biometric/health evidence indefinitely because backups are convenient. Maintain a purge/deletion replay procedure and test it. Retention changes and destructive prune operations need separate recorded approval.

## Primary references
- https://supabase.com/docs/guides/platform/backups
- https://restic.readthedocs.io/en/stable/030_preparing_a_new_repo.html
- https://restic.readthedocs.io/en/stable/045_working_with_repos.html
- https://restic.readthedocs.io/en/stable/050_restore.html
