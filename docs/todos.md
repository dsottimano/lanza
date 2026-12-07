# December 7 agent connection recovery

Released shared 0.1.39 from source 21c0df0. Connect an agent can retrieve a pending GitHub approval after reopening the panel, explains which tab to return to, and supplies a Claude Code command with the site URL and bearer credential. Already-consumed or expired approvals require a fresh code. Tokens remain in memory on the CMS side.

670 server/script tests and 686 CMS tests passed. Site validation was clean. The shared build produced 15 pages and a clean onboarding checkout built four pages with the local tarball. Empty collection and bundle-size warnings remain. Chrome loaded the built admin shell locally. Trusted publishing run 47878232427 succeeded. Verified npm latest 0.1.39, critical 0.1.5, and downloaded registry SHA-512. A clean onboarding install built four pages from the public package. Verified the exact onboarding main pin at 29bcb77.

DefineMG production 6585b45 and staging d01d5c8 both passed clean installs and built 39 pages. Eight tenant contact tests passed. The four existing template script warnings remain. Compared each branch against its pre-upgrade tree. Only the package and lockfile changed on each branch, preserving the separate article revisions. Cloudflare Pages deployments 0b5dd0e1 and 80f59ae7 succeeded. Verified the production and staging sign-in pages and live article markup. The live CMS asset requires sign-in. The remaining check is the colleague's GitHub approval and connected Claude session.

# December 4 writing focus follow-up

Released 0.1.38 with a paragraph focus indicator, a searchable Media sidebar and a shared image picker. The picker lists supported raster images from public site folders, including original tenant assets and CMS uploads. Selecting an existing image updates the field in the current editor. Uploads use the existing staging upload operation. Gallery browsing is available in the CMS; MCP has no dedicated gallery picker. Verified 670 server/script tests, 684 CMS tests, clean shared site validation and a 15-page shared build. DefineMG's four existing template warnings remain. Source 7770f67, trusted publishing run 47381121134, npm latest 0.1.38 and onboarding pin fa26615 verified. Downloaded SHA-512 verified. Clean public-package builds produced four template pages and 39 DefineMG pages. Local Chrome verified search and selection of the existing featured image, dialog dismissal, typing and focus styling. Both Cloudflare deployments succeeded. DefineMG production 5c30bbe retained the exact published article, staging a2b046c retained the exact saved revision. Both CMS sign-in pages responded successfully. Authenticated production editing was not exercised.

# December 4 editor and agent connection handoff

Released 0.1.37 from source commit `a0711c9` on `fix/verified-updates-and-draft-integrity`. The CMS header exposes the existing agent connection panel to authorized administrators in regular and focus views. Custom bodies can be edited as text passages or HTML source with a sandboxed structural preview.

670 server/script tests and 683 CMS tests passed. A separate local editor regression opened the saved DefineMG traffic article, edited a heading and reopened the result, checking exact source equality outside the heading and all ten chart attributes. Shared site validation passed with zero warnings. Astro reported 99 hints. The shared build generated 15 pages. The packed CMS built 39 pages in an isolated DefineMG staging checkout with four existing template script warnings. Trusted publishing run 47349196947 passed. Verified public npm latest, downloaded SHA-512 integrity and clean builds from the registry for the four-page onboarding template and 39-page tenant. Template main pins 0.1.37 at `536b422`. DefineMG staging and main are at `43817bc` with the verified lockfile. Cloudflare staging deployment `46bc7afd` and production deployment `f63f7f00` succeeded. Both CMS sign-in pages returned 200 and the public article contains all ten chart definitions. An authenticated browser save remains unverified.

# Security and upgrade review — December 3, 2026

Released 0.1.36 on December 4 from source commit `ae2bf8c` on `fix/verified-updates-and-draft-integrity`.
Entry and content-type writes use the revisions they read. Schema and template checks honor staging deletions.
Software distinguishes the running CMS build from both Git pins. Verified updates test the candidate
and lockfile before advancing staging. Tenant setup and supported Node versions are in
[verified updates](verified-update-workflow.md).

670 server/script and 683 CMS tests passed on Node 22.23.4. Full root audit clean. Site checker
reported zero errors and warnings. Astro check reported zero errors, zero warnings and 99 hints.
The shared site built 15 pages. Both the packed four-page starter and the 39-page DefineMG
upgrade compiled Pages Functions and had zero production advisories after clean installs.
DefineMG retained its four existing script warnings and its rendered main content matched the
baseline. Empty collection and bundle-size warnings remain. The old incompatible tenant
snapshot failed verification with its original 20 errors and the test staging tip stayed intact.

The workflow passed local authorization, validation and build exercises. Hosted GitHub dispatch,
a real tenant workflow write and authenticated browser verification are pending.

npm latest and the verified onboarding template pin are 0.1.36 (template main
`af1ec33`). Trusted publishing run 47308871800 uploaded the package with
provenance. Its subsequent npm 11 signature check failed on an unavailable
lru-cache attestation key. npm 12.2.3 independently verified all 318 source
dependency signatures and 107 attestations. The downloaded tarball matched
registry SHA-512. A fresh onboarding checkout installed the public release,
passed a clean engine-strict install and production audit, built four pages,
and verified 233 dependency signatures and 95 attestations. The workflow
now uses the verified client for that final check. Existing tenant upgrades
are separate. DefineMG remains on 0.1.35.

# Lanza 0.1.35 and DefineMG deployment — December 3, 2026

Writing tools live in Details. Both publish routes use the grouped review and its
displayed snapshot. Source/tag 15cfe0f, trusted publish run 47214149954, npm latest
0.1.35. Verified public tarball integrity, clean starter build and onboarding main
ca5ea15 exact 0.1.35 pin. 652 server/script and 689 CMS tests passed. Astro check
reported 0 errors, 0 warnings and 99 hints.

DefineMG migrated 16 designed pages in 536e0a5, then deployed the public 0.1.35
pin and lockfile in db04091. Both Cloudflare builds succeeded (production 8063a8b6,
staging 8cc0b820). Compared rendered page content before and after, verified CMS
title edits on the 16 routes, 8 contact tests and 39-page build. Four checker warnings
flag existing tenant scripts. Live /posts/ redirects to /blog/. Authenticated
editor/publish interactions were covered by component tests only. Other tenants
require separate review. Potential follow-up: preflight software updates against
tenant content before committing a dependency change to staging.

# Preview indexing default — October 15, 2026

Shared staging/preview robots meta noindex is publicly released in **0.1.30**.
Source, packed and public-registry tenant staging/production builds verified;
512 server/script and 646 CMS tests pass, along with site/Astro checks.
npm latest and remotely verified onboarding pin are **0.1.30**. Source/tag
`1b320a6`, publishing run `38745391137`, template commit `d82722d`.
Existing tenants need their own reviewed upgrade/rebuild; no tenant deployment claimed.
See [current handoff](handoff-2026-10-15.md) for exact checks and next steps.

# GitHub co-admin release — October 14, 2026

**0.1.29 is publicly released and verified.** Tag/source
`6f358900a19287b83da46f3ced2d31c3ecc562af`, successful trusted-publishing
[run 38592469032](https://github.com/dsottimano/lanza/actions/runs/38592469032).
Product main/staging contain the release. npm latest is 0.1.29, signed provenance
present, and the public download exactly matches the tested tarball. Fresh
public-registry tenant build and legacy Functions compilation passed at
`/tmp/lanza-public-0.1.29-20261014`. Onboarding remote main
`aadcc22beb322cc5456f963a0952bd49c6164d64` now pins 0.1.29, verified remotely.

People manages its separate GitHub access policy without Cloudflare credentials or
deployment. Legacy grants migrate on Save; CMS/MCP share live revocation. Verified
512 server/script + 646 CMS + 24 OAuth tests and the builds/typechecks described in
[current handoff](handoff-2026-10-14.md). Existing warnings remain. No real tenant
upgrade, authenticated browser pass or separate OAuth Worker deployment occurred.

Next: owner reviews/publishes an intended tenant's 0.1.29 update and saves its People
list to migrate; verify real access and revocation. No pending npm/template release
action. Existing tenants are not automatically upgraded.

# CMS co-admin management — October 13, 2026

Public npm latest is **0.1.28**, verified downloadable with a fresh public-registry
install/build and legacy Functions compile in `/tmp/lanza-public-0.1.28-20261013`.
Released from `36821bcf9caeb29b61552620dfd9c321386c677f`, tag `v0.1.28`, via
[successful run 38449852277](https://github.com/dsottimano/lanza/actions/runs/38449852277).
Template main `fdc4720022a7bbee52c3bd5a5e7653b6120d4a1e` pins 0.1.28, verified remotely.
Public integrity: `sha512-IrPicizkIV+pGVCTvvzTLeJCAJ8hAXYjTDT5WuBuv+mfbNJjajchmpQDyvLObHYVkWicbZ/7BZI+kIWTT0M0iQ==`.
npm needed several minutes of processing after CI green. Existing tenants unchanged.

Settings → People now embeds CoAdmins: owner-only add/remove, save and deploy,
load current policy, check deployment, and retry deployment without rewriting it.
The `/admin/api/people` endpoint checks raw GitHub admin identity (never delegated
role alone), same-origin POSTs, bounded input, configured-credential target pinning
and the Cloudflare project's repository binding. It changes only the Production
LANZA_SITE_ADMINS key. Stale forms are refused; saved policy and active deployment
access are explicitly separate. It reuses a complete configured hosting connection,
or accepts the owner's Pages Edit token/account/project in the CMS for the current
tab and request only. It creates no token store or GitHub invitations. Delegates
see an explanation, not management controls. Vite uses the same handler.

Verified 511 server/script tests, 646 CMS tests, CMS typecheck/build, Astro check
(0 errors/warnings, 99 existing hints), site checker (0 errors/warnings), product
build and legacy Pages Functions compilation. Rebuilt CMS before packing with
scripts disabled. `/tmp/lanza-site-0.1.28.tgz` installed and built in fresh template
tenant `/tmp/lanza-people-tenant-20261013`; its Functions compilation passed too.
No real Cloudflare write/deployment or authenticated browser pass was performed.
Existing empty-taxonomy and large-chunk build warnings remain.

Known limits: Cloudflare PATCH has no atomic compare-and-swap, so two simultaneous
owner saves can race despite the stale-form check. Encrypted/malformed existing
policy needs correction in Cloudflare before CMS editing. The separate optional
OAuth Worker still needs its own matching setting. Writers capable of deploying
arbitrary repository code remain outside the CMS role boundary. See security-model.

The user plans a new site but hit `setup_failed` before seeing repository creation.
The broker previously swallowed OAuth, identity, generate, config and staging errors
under that one code with no useful diagnostics. No historical root cause is proven.
In isolated worktree `/tmp/lanza-broker-auth-20261013`, branch
`fix/onboarding-account-errors`, commit `c90588e55c1ccf3320ad56c64938fc59cbe2d49f`
adds GitHub `prompt=select_account`, an explicit disconnected identity label, a
proper hidden-attribute CSS rule and stage-specific safe errors/logging. Eight
broker tests, TypeScript and legacy Functions compilation pass; pushed broker main.
Original `../lanza-broker` index/state/test local edits were preserved and not shipped.
Broker Cloudflare Pages deployment `e4da5db2-af56-4cc7-a6bb-db133437c462` succeeded.
Verified actual `https://connect.lanzacms.com/` HTML contains the new controls and
errors; live OAuth-start redirect contains `prompt=select_account`. No authenticated
OAuth/repository-creation test was performed. Next: user retries account selection.
The private DefineMG tenant remains untouched; co-admin Cloudflare writes remain
unverified on that real tenant. The wizard cannot enumerate GitHub browser sessions.

# Delegated site administration — October 13, 2026

Public npm `latest` is now **0.1.27**, published with signed provenance from
`2380ac202d3ac43313c9d27876a06683b6a0a300`, tag `v0.1.27`, successful
[run 38447165456](https://github.com/dsottimano/lanza/actions/runs/38447165456).
Main and staging contain that release. Onboarding template main is now
`d56f5ca24b8e945b592001192703a4a36867e8dc`, verified remotely, and pins 0.1.27.
A clean tenant downloaded the public registry package, built and compiled legacy
Pages Functions successfully at `/tmp/lanza-public-0.1.27-20261013`.
Public integrity matches the prepared tarball exactly:
`sha512-1FYMrWnaS1LqJsmCTjAOMpCicLxr88KPbrCW4CZumx8rxveLzcIkViVFoFpKMnSZRMcZI2PeUkucxDW8wUhFXg==`.

The first workflow (38446708869) failed twice before publication on the existing
request-dialog test's fixed event-loop flush count. The test helper now waits for
actual dialog readiness; all 501 server/script and 642 CMS tests passed in CI.
The unpublished tag was moved to include that test-only correction. npm then
processed the successful publish before public download became available.

Shared CMS and MCP now accept hosting-configured `LANZA_SITE_ADMINS`: exact,
comma-separated GitHub logins, only when GitHub already grants repository write
access. Native owners retain access; delegates get site administration, publishing,
software updates and private requests/Research, using their own GitHub token.
Hosting-token access remains restricted to native GitHub repository admins.
Grants are applied after the raw identity cache; malformed settings fail closed.
The optional OAuth Worker needs its own matching deployment variable; plugin
listing has a read scope and plugin execution remains explicitly unsupported there.

Verified: 501 server/script tests, 642 CMS tests and 24 optional OAuth tests passed;
CMS build/typecheck, optional Worker typecheck, site checker (0 errors/warnings),
Astro check (0 errors/warnings, 99 hints), public build and legacy Pages Functions
compilation passed. Explicitly rebuilt CMS before packing with lifecycle scripts
disabled. `/tmp/lanza-site-0.1.27.tgz` installed into a fresh template tenant at
`/tmp/lanza-delegation-tenant-20261013`; its public build and legacy Functions
compilation passed. Existing empty-taxonomy/large-chunk warnings remain.
Browser interaction and the real private tenant are unverified.

Next action: the site's owner must upgrade and publish its software to 0.1.27,
set Production `LANZA_SITE_ADMINS` in Cloudflare Pages Variables & Secrets to the
exact collaborator GitHub usernames separated by commas, and redeploy. Existing
collaborators then refresh the CMS. Hosting access remains owner-only.
`DefineMG/define-media-group` is personal/private and unavailable to the current
GitHub credentials; the user declined further tenant details. Do not retry access
or invent delegated usernames. This work does not upgrade that tenant.

# Public release recovery — October 13, 2026

Product main and staging now contain the integrated feature work at `ab9d01b`.
Tag `v0.1.26` completed the trusted-publishing workflow successfully:
https://github.com/dsottimano/lanza/actions/runs/38425473067.
npm `latest` is verified as **0.1.26**, with signed provenance. A clean tenant
downloaded the public registry tarball, built successfully and passed legacy Pages
Functions compilation. Its integrity matches the locally tested tarball exactly.
The onboarding template now pins 0.1.26 at `dsottimano/lanza-template` commit
`41153bfb2040e7c84d8417dc0d2b69da340c8a58`, verified on remote main. npm processing
took several minutes after CI succeeded; the template was updated only after the
public download/build passed.

Next release action: the friend's existing 0.1.16 site needs its owner to stage the
0.1.26 software update, review/publish it and verify its deployment. Its URL and
repository were not provided; no existing tenant was automatically upgraded.
AGENTS.md and CLAUDE.md now require live npm/template checks and an explicit release
question when publication is not already authorized.

Current checks: 491 server/script tests and 639 CMS tests passed; CMS build and
typecheck, Astro check (0 errors, 99 hints), site checker (0 errors/warnings),
public build, packed fresh-tenant build, draft exclusion and legacy Pages Functions
compilation passed. Existing empty-taxonomy and large-chunk warnings remain.
Optional Worker integrations have separate typechecks and are excluded from the
Astro project; they are not shipped in the npm package. Browser interaction and a
friend's existing-site upgrade are not established by these checks.

# Previous provenance delivery — October 11, 2026

Shared source now implements agent text provenance; see [contract](agent-provenance.md).
Verified 491 server/script tests and 639 CMS tests, CMS typecheck/build, site checker
(0 errors/warnings), public build, legacy Pages Functions compilation and a real
browser editor round-trip. Private package 0.1.26 is installed and built in Pananómica.
Public npm release and product main integration were pending at that checkpoint.
The existing task queue follows; these checks do not claim unrelated backlog completion.

# Lanza work list

Updated 2026-10-10. Start here after clearing conversation context.

## Read first

1. [Product vision](product-vision.md): agreed direction and v1 boundaries.
2. [Thoughts v1](thoughts-v1.md): implementation contract and unresolved mechanics.
3. [Current handoff](handoff-2026-10-14.md): prepared release, checkpoints and next action; links to prior tenant work.
4. [Delivery evidence](agent-requests-delivery-2026-10-10.md): shipped CMS fixes and limits.
5. [Security model](security-model.md) before touching auth, repository access or MCP.

The previous 746-line list is preserved in [TODO history](todos-history.md).
It is historical evidence, not the current queue. Do not repeat old auth migrations,
release old package versions, or treat old test counts as the current baseline.

## Active plugin integration — October 11

`lanza` on `feat/plugins-cms` now incorporates `feat/agent-requests` and all three
research-collector commits. Retained local CMS changes were compared and reconciled;
the pre-integration stash and `/home/dsottimano/source/lanza-recovery-20261011-105359`
preserve the original files. No tenant publication or remote push occurred.

Plugin API v1 and the manual Research workspace are implemented; see
[plugin contract](plugins-v1.md). Remaining product expansion: scheduling with an
explicit tenant runtime, multi-article research, historical snapshot browsing,
custom CMS component adapters and reviewed data migrations. Do not claim that the
old standalone collector cron drives the CMS refresh or its disable switch.

## Next session: content first

- [ ] Continue **Article 1 — How Earthquake-Proof Is Panama City?** with the human's
  latest saved prose. Read current staging and private requests before changing
  anything. Verify factual claims against primary sources; distinguish magnitude,
  local shaking and building performance. Do not rewrite the author's voice wholesale.
- [ ] Complete the requested research workflow: inspect the existing research
  schema/UI and collector before adding more. Prove a deterministic refresh from
  recorded sources, dated snapshots and a reviewable diff. Worker deployment and
  cron execution are not established; do not mark them working from local tests.
- [ ] Review the new staging homepage with the owner. Writer now owns `/` through
  Pages → English → Home; starter copy is still placeholder copy. Old setup content
  is a draft backup. Publication remains the owner's Review & publish action.
- [ ] Create a Spanish article draft when requested, using the existing translation
  tools and latest source SHA. No Spanish article was created as a test.

## Product follow-ups from the real tenant

- [ ] Make request status unambiguous: **Resolved is not Answered**. A request with
  no reply must not suggest that the assistant supplied one. Preserve existing
  requests; verify answer rendering and the no-answer state in the real browser.
- [ ] Finish the real ChatGPT connection proof. Inspect existing OAuth Worker,
  plugin template and MCP instructions first. Ordinary browser/terminal sessions
  cannot read an unsaved live editor. Saved requests do not wake a chat. See
  [connection status](chatgpt-integration.md); client setup remains unverified.
- [ ] Audit privacy setup and public→private repository transitions. Preserve the
  already-private tenant; check existing implementation before coding. Offer an
  explained repository-visibility choice during onboarding and in Settings, with
  clear consequences for public source versus a public website.
- [ ] Verify owner/editor concurrent publishing, session-refresh races and remaining
  media/editor cancellation/accessibility against the latest code. Existing live
  tests cover specific interactions, not every workflow.
- [ ] Show deployment completion/failure separately from successful Git publication.
- [ ] Review CLI recipe write-phase failures and concurrent filesystem changes;
  input preflight is not a rollback transaction.
- [ ] Evaluate server-side publication protection; the local hook is not a
  repository-wide policy.

## Release and integration

- [x] Reconcile the integrated feature work with product main/staging and retained
  local work. Both remote branches now contain `ab9d01b`; no content conflicts.
- [x] Run the current suite, explicitly rebuild CMS assets, validate the packed
  fresh tenant and compile Pages Functions. See the October 13 checkpoint above.
- [x] Release shared npm 0.1.26 through GitHub trusted publishing, verify the public
  package in a clean tenant and update the onboarding template. Existing private
  tarball tenants remain separate upgrades; source, package and deployment differ.
- [ ] Verify each intended deployment against its commit and actual URL, including
  staging and production. Preserve CMS edits through every reconciliation.

## Completed this session

Implemented in the shared feature branch and delivered to Pananómica: highlighted
text requests and replies, selection-anchored actions, Delete post, clearer
publication controls, clipboard image upload/removal, language navigation,
MCP translation tools, starter homepage choice with draft backup, and language
chooser escape controls. The installed tenant homepage was separately corrected
on staging. See [delivery evidence](agent-requests-delivery-2026-10-10.md) and the
[current handoff](handoff-2026-10-10.md). This is not a public npm release or proof
of automatic ChatGPT connection.

## Locked product decisions

- Lanza helps people capture, develop, own and eventually publish human thought.
- People talk with ChatGPT or Claude, ideally in voice mode. Their connected
  assistant organizes and saves thoughts. Do not build another chat app or voice
  recorder in the CMS as the first step.
- V1 stores portable notes in the person's private GitHub repository. D1/R2 are
  deferred, not prerequisites. A second repository is not required for v1.
- Notes stay outside website collections and public output. Private repo source
  can coexist with a public website; repo collaborators can still read the notes.
- Human contributions, assistant interpretations, sources and revisions remain
  distinguishable. Git authorship does not prove human thought.
- The CMS supports reviewing, finding, developing and curating thoughts and public work.
- Preserve sovereign auth: no broker-held customer credential.
- Plugins are built by an agent for the human and owned in the human's repository.
  No third-party plugin installation or marketplace.

## Optional domain and monetization setup

- [ ] **Connect a domain without nagging.** Add Site settings → Domains with the
  current address and an optional Connect a domain action. Offer a secondary
  “Optional: connect your domain” link on onboarding success. No banners, badges
  or pending tasks. Explain provider-specific DNS changes, check connection and
  HTTPS status, and keep the existing address working during setup. Expose domain
  status and setup guidance through MCP; require explicit authorization for DNS
  changes. Verify Cloudflare's current custom-domain requirements before building.
- [ ] **Evaluate Cloudflare Monetization Gateway as an opt-in integration.** Keep
  Monetization off by default and independent of launching a site. Explore paid,
  read-only access to selected datasets, APIs and MCP data tools (Pananómica's
  economic and real-estate data is the initial use case). Separate paid data
  endpoints from the authenticated CMS editing MCP; preserve private research.
  Explain audiences, pricing, receiving wallet and payment verification, and expose
  configuration/status through MCP with explicit approval before enabling charges.
  Recheck eligibility before implementation: as checked on 2026-10-10, closed beta,
  US-based buyers and sellers, account older than 60 days, Cloudflare-proxied zone
  older than 30 days, plus account/security requirements. Do not promise immediate
  activation for a newly connected domain. Sources: [overview](https://developers.cloudflare.com/monetization-gateway/),
  [eligibility](https://developers.cloudflare.com/monetization-gateway/eligibility/),
  [setup](https://developers.cloudflare.com/monetization-gateway/get-started/).

## Longer-term: prove one complete thought workflow

- [ ] **Verify the real client path first.** On a disposable private tenant, prove
  the intended ChatGPT/Claude client can call connected tools in the intended
  conversation mode. Voice compatibility is unverified. Record exactly what reaches
  the tool: verbatim text, approved summary, attachment, or neither.
- [ ] **Implement private-repository checks.** Recheck actual onboarding creation
  and runtime visibility; documented private-by-default intent is not proof of
  enforcement. Refuse private-note operations on public repos. The product repo is public.
- [ ] **Define note files and save semantics.** Text, quotes and links first;
  stable IDs, sources, timestamps and separate origin labels. Use `notes/`, outside
  website collections and `public/`. Decide the branch strategy against Publish
  and Discard before wiring saves; see [Thoughts v1](thoughts-v1.md).
- [ ] **Implement save/read/find/develop tools.** Extend tenant MCP with confined
  paths, bounded retrieval, conflict detection and retry-safe creation. Tool names
  in the design are proposals, not shipped APIs.
- [ ] **Add a Thoughts workspace.** Browse/search/read notes, inspect contributions
  and sources, and make human edits. Keep website management available. No mandatory
  title, category or publishing date just to save a thought.
- [ ] **Develop selected material into writing.** Explicitly copy chosen material
  into an article/page draft; preserve the source. Publication remains the existing
  reviewed website workflow. No bulk exposure of underlying thinking.
- [ ] **Test privacy.** Public pages, feeds, sitemap/search, preview builds,
  `llms.txt`, `site-system.json`, assets and package output must not contain notes.
  Authenticated note retrieval is intentional and must preserve repository authorization.
- [ ] **Complete the real-assistant round trip.** Save, retrieve in another
  conversation, develop, review in CMS, publish a chosen derivative and verify the
  note stays private and survives website Discard.

## Earlier completed work

September publishing reconciliation, schema/page contracts, starter expansion,
brand preview and product-page migration are recorded in the
[September handoff](handoff-2026-09-07.md), [publishing contract](publishing.md)
and [October production review](admin-production-review-2026-10-10.md).
Historical test counts are evidence for those checkpoints, not today's baseline.

## Finish the current product pass

- [ ] Align homepage copy, SEO and CMS guides with conversation-first GitHub v1.
  Preserve the owner's latest English hero text (“Your website, your rules. Free,
  forever.”). Review remaining sections and translations with the agreed direction;
  do not replace approved copy or advertise the notebook as shipped.
- [ ] Simplify designed-page settings: remove irrelevant block/image/excerpt controls
  where the chosen template does not use them. Page blocks are already retired.
- [ ] Layout/template switching for installed designs remains open.
- [x] Implement the initial agent-built plugin contract: manifests, tenant server
  modules, declared settings, shared CMS/MCP operations and private Research with
  reviewable editor proposals. Verified locally, not deployed. See
  [Plugin API v1](plugins-v1.md) for the explicit extension limits.
- [ ] Improve content-type deletion discoverability. It works under Advanced
  settings → Remove content type, but the user could not find it. No subsequent
  visibility improvement was implemented.
- [ ] Browser-check sidebar, content types and header/footer, including narrow
  widths, language switching with unsaved edits and owner/editor navigation. Tests
  and builds passed; no browser pass was performed for these September 7 changes.

## Later

- [ ] Explicit note connections, cited retrieval and related-thought suggestions.
- [ ] Real resurfacing mechanism; no fake background memory or scheduled reminders.
- [ ] Private image/audio attachments when client transport is proven. Never use
  website public uploads for private notebook attachments.
- [ ] Search/index scaling; reconsider D1/R2 when file-based retrieval warrants it.
- [ ] Crawler analytics, separate from the notebook MVP. OAuth permissions were
  discussed, not changed. Ongoing analytics access must respect the no-broker-token
  invariant. Full raw HTTP logs are not the free-tier baseline.
- [ ] Optional licensing research much later, with separate explicit consent.

## Existing engineering backlog: verify before resuming

Historical details remain in [TODO history](todos-history.md). Recheck these areas
against code rather than asserting that every old finding remains open:

- Publishing paths outside the new CMS snapshot flow and reliable preview claims.
- Entry/schema/template validation, detail/list scopes and generated routes.
- Write atomicity, optimistic concurrency and transient-read retries.
- Third-party agent tests, media transport and safe uploads.
- Content-type routes/deletion, multilingual setup, relations, taxonomies,
  listing filters/pagination and galleries.
- True inline preview editing, body-region mapping and pending counts.
- Duplicated catalogs, inaccessible settings and decision-oriented review.
- [CMS findings](cms-review-todo.md), credential rotation in
  [keys and secrets](keys-and-secrets.md), and bot branch confinement.

Superseded TODOs include the zero-secret auth migration, “CMS redesign not started,”
missing page-template authoring guidance, and missing preview-to-field focus.

## Verification and release

```sh
npm test
npm --prefix admin run build
npm run check:site
node bin/lanza.mjs build
```

Site validation currently reports zero errors and warnings; the earlier header
scope errors are fixed, and validation runs during `lanza build`. For Functions/package
changes also compile Pages Functions and build a real tenant from the packed
package; monorepo success does not prove tenant imports work. Follow the Wrangler
skill before invoking Wrangler. See [release-plan.md](release-plan.md); archive
commands are not current authorization to publish. Preserve existing local edits.
