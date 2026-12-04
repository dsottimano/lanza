# Verify a Lanza update in GitHub Actions

A tenant owner can opt in to building a proposed software update against the exact CMS draft. A successful run commits the verified package pin and lockfile to the tenant’s `staging` branch. Publishing the site remains a separate CMS action.

## Install in a tenant

1. Copy [the workflow](../scripts/workflows/lanza-verify-update.yml) to `.github/workflows/lanza-verify-update.yml` on the tenant’s trusted default branch, `main`. An installed Lanza package containing this feature also ships the copy at `node_modules/lanza-site/scripts/workflows/lanza-verify-update.yml`.
2. Enable GitHub Actions and allow the pinned official checkout and setup-node actions. The repository must allow the workflow token to commit to `staging` under its branch rules. Protect changes to the workflow on `main`. No PAT, deploy key, environment secret or cache is required.
3. In a CMS with verified update dispatch support, sign in as a native repository administrator or a delegated site administrator listed in **Settings → People**, open **Software**, and request an exact stable release. The CMS endpoint dispatches `repository_dispatch` with event type `lanza-verify-update`. The client payload contains only `version` and `stagingSha`, the full current staging commit ID. A queued response means GitHub accepted the request.
4. Open **Actions → Verify Lanza update** in the tenant repository. Select the run named for the requested version and staging SHA. Its prepare, build and stage logs show where it stopped. The successful stage log includes the resulting commit URL. Review that staging change in the CMS before publishing. If staging moved, request the update again so the new draft gets its own build.

## Run verification from a tenant checkout

**Software** provides a command for the selected release when the workflow is unavailable. Run it in a trusted local checkout with permission to push to its `origin/staging`. The helper fetches the current staging tip, creates a temporary worktree, resolves the public package, and tests the candidate using the tenant’s build script. A successful run stages only the manifest and lockfile; the working checkout keeps its local edits. Refresh Software and open **Review & publish** to review the staged draft.

Lanza 0.1.36 supports Node 22 from 22.23.4, Node 24 from 24.15.0, and Node 26 or newer. Use a supported version for both verification and the tenant’s Cloudflare build.

## What the run checks

Every job checks the current GitHub permissions of both the dispatch sender and the user initiating a rerun. Native repository administrators can proceed even if the People policy is unavailable. A writer or maintainer must also appear in the administrator list in `policy.json` on `lanza-access`. The workflow reads the file at the verified branch commit and rechecks the tip after reading. A missing, invalid or concurrently changed policy blocks delegates.

Administrators granted access only through the legacy Cloudflare `LANZA_SITE_ADMINS` setting can use the tenant checkout command above. A native administrator can review and save the list in **Settings → People** to enable delegated workflow updates.

Each job checks the staging ref, confirms the requested stable version exists on public npm, and checks the current `critical` dist-tag. An unavailable or malformed floor stops the run.

Preparation reads regular Git blobs through the API and changes only `dependencies["lanza-site"]` in the manifest. It resolves the lock on a fresh runner with install scripts disabled. An absent lockfile is generated. A symlink, executable, directory or submodule at either package path fails validation. The generated lock is bound to the release’s registry integrity. With a previous lock, unrelated locked packages must compare equal. If npm needs a broader reconciliation, review the dependency changes separately.

A second GitHub-hosted runner checks out the exact staging SHA with read-only repository permission and credential persistence disabled. It installs the candidate using `npm ci --ignore-scripts --engine-strict`, checks the installed version, runs `check:site` when declared, and runs the tenant build. The workflow pins Node 22.23.4. Configure the tenant deployment runtime to support the selected release as well.

The write job runs on a third fresh runner. It reads the original manifest from GitHub, reconstructs the one-field edit, and independently validates the bounded lock data from preparation. Tenant builds supply only their success status. The write job performs no checkout, package installation, artifact download or Git hook execution. Its GraphQL commit names exactly two root paths and sets `expectedHeadOid` to the reviewed staging commit. GitHub rejects the write if staging has since moved or disappeared. A force push or branch recreation at a different SHA also invalidates the review.

This copy supports single-package npm tenants using public registry dependencies, a regular root manifest and either a v3 lockfile or no lockfile. Workspaces, overrides, local dependencies and shrinkwrap files require a separately reviewed update. Lock input is limited to 2 MB and the compressed, base64-encoded candidate to 90 KB to fit the job handoff. With no prior lock, npm resolves all existing dependency declarations for the first time.
