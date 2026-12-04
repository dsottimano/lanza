// Registry releases and Git branch selections. The CMS build carries its own
// version separately so a failed deployment cannot be shown as running.
import { compareVersions, isVersion } from "../../../scripts/release-version.mjs";
import { version as cmsVersion } from "../../../package.json";
import { ref } from "vue";
import { GitHubError, type GitHubClient } from "./github";
import { REPO } from "./config";

export { compareVersions, isVersion };

export const PACKAGE_NAME = "lanza-site";
const REGISTRY = `https://registry.npmjs.org/${PACKAGE_NAME}`;

export interface RegistryInfo {
  latest: string;
  /** Minimum safe version (the `critical` dist-tag), if the publisher set one. */
  critical: string | null;
  /** Every published version, newest first, with its publish time. */
  releases: { version: string; date: string | null }[];
}

export interface VersionState {
  /** Dependency pin selected on the production branch. */
  live: string | null;
  /** Version on the drafts branch — differs only when an update is staged. */
  staged: string | null;
  registry: RegistryInfo | null;
  /**
   * This repo IS `lanza-site` — its own `version`, not a pin. Releases are made
   * FROM here, so there is nothing to update to; what matters instead is whether
   * the source is ahead of what has been published (see `unpublishedSource`).
   */
  source: string | null;
  /** This repo has no lanza-site dependency: a pre-package fork, not updatable. */
  unmanaged: boolean;
  /** Registry unreachable (offline, npm down) — state is unknown, not "current". */
  offline: boolean;
}

// The release that introduced this screen. Older versions have no update UI at
// all, so moving to one removes the only way back: the owner would have to edit
// package.json on GitHub by hand. Observed for real — a test site reverted to
// 0.1.1 and lost the button it needed to return.
//
// This is not a one-off fixed by time. Any revert that crosses a release which
// added UI loses that UI, so the guard is permanent even as the number ages.
export const SELF_UPDATE_SINCE = "0.1.3";

/** True if switching to `version` would leave the owner with no way back here. */
export function strandsOwner(version: string): boolean {
  return compareVersions(version, SELF_UPDATE_SINCE) < 0;
}

/**
 * The pinned version string, or null when this repo does not track a released
 * version of the package. A range prefix is stripped (we pin exact) and so is a
 * leading `v` — `v1.0.0` otherwise parsed to [0,0,0] and read as ancient.
 *
 * Anything that is not a version number after that — `file:../lanza`, a git URL,
 * `*`, `latest` — is deliberately null, i.e. UNMANAGED. It is a self-hoster or a
 * fork, not a site on a release, and the old code judged it version 0: below every
 * floor, so the CMS nagged and the broker's fan-out force-rewrote it. Reporting
 * "not updatable" is both true and what the broker now does (fanout.ts verdictFor).
 */
function pinnedVersion(pkg: Record<string, unknown>): string | null {
  const deps = pkg.dependencies as Record<string, string> | undefined;
  const raw = deps?.[PACKAGE_NAME];
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/^[\^~>=<\s]+/, "").replace(/^v/, "");
  return isVersion(cleaned) ? cleaned : null;
}

/**
 * The version a repo that IS `lanza-site` builds from — its own `version` field.
 *
 * This repo is where releases come from, so it holds no dependency on itself and
 * every pin below reads null. That is indistinguishable, by pin alone, from a fork
 * made before the package existed — and the two were in fact collapsed, so
 * lanzacms.com told its owner it "was created before Lanza shipped its code as a
 * package". It is the package. Read the name and the state stops being a guess.
 */
function sourceVersion(pkg: Record<string, unknown>): string | null {
  if (pkg.name !== PACKAGE_NAME) return null;
  const version = pkg.version;
  return typeof version === "string" && isVersion(version) ? version : null;
}

/** Both readings of one package.json — a pin to follow, or being the thing itself. */
async function readPin(
  client: GitHubClient,
  ref: string,
): Promise<{ pin: string | null; source: string | null }> {
  try {
    const { data } = await client.loadJson("package.json", ref);
    return { pin: pinnedVersion(data), source: sourceVersion(data) };
  } catch (e) {
    // A missing package.json means the same thing as a missing dependency here:
    // nothing to update. Anything else is a real failure worth surfacing.
    if (e instanceof GitHubError && e.status === 404) return { pin: null, source: null };
    throw e;
  }
}

export async function fetchRegistry(): Promise<RegistryInfo> {
  const res = await fetch(REGISTRY, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`npm registry returned ${res.status}`);
  const doc = (await res.json()) as {
    "dist-tags"?: Record<string, string>;
    versions?: Record<string, unknown>;
    time?: Record<string, string>;
  };
  const tags = doc["dist-tags"] ?? {};
  // Filter at the boundary: every key of `doc.versions` becomes a clickable Update
  // button and `latest`/`critical` drive the offer and the floor. A malformed tag
  // must read as ABSENT, not as a version — absent means no offer and no floor,
  // which is already the safe default everywhere below. See isVersion.
  const releases = Object.keys(doc.versions ?? {})
    .filter(isVersion)
    .sort((a, b) => compareVersions(b, a))
    .map((version) => ({ version, date: doc.time?.[version] ?? null }));
  return {
    latest: isVersion(tags.latest) ? tags.latest : "",
    critical: isVersion(tags.critical) ? tags.critical : null,
    releases,
  };
}

export async function loadVersionState(client: GitHubClient): Promise<VersionState> {
  const [production, working] = await Promise.all([
    readPin(client, REPO.productionBranch),
    readPin(client, REPO.branch),
  ]);
  const live = production.pin;
  const staged = working.pin;
  let registry: RegistryInfo | null = null;
  let offline = false;
  try {
    registry = await fetchRegistry();
  } catch {
    offline = true;
  }
  // The live branch decides: it is what the deployed site actually builds from.
  const source = production.source ?? working.source;
  return {
    live,
    staged,
    source,
    registry,
    // Being the source is not being unmanaged. One has nothing to update BECAUSE it
    // is where updates come from; the other has no way to update at all.
    unmanaged: live === null && staged === null && source === null,
    offline,
  };
}

/** True when a newer release than `current` exists. */
export function updateAvailable(state: VersionState): boolean {
  const current = state.staged ?? state.live;
  if (!current || !state.registry?.latest) return false;
  return compareVersions(state.registry.latest, current) > 0;
}

/**
 * For the source repo: is its own version newer than anything published?
 *
 * That is the only "is there something to do" question this screen can answer here,
 * and it is the useful one — a source site running 0.1.12 while the registry's
 * newest is 0.1.11 means every tenant is on code older than this one, because a
 * release is what carries it to them.
 */
export function unpublishedSource(state: VersionState): boolean {
  if (!state.source || !state.registry?.latest) return false;
  return compareVersions(state.source, state.registry.latest) > 0;
}

/** True when the selected pin is older than the `critical` floor. */
export function securityUpdateRequired(state: VersionState): boolean {
  const current = state.staged ?? state.live;
  const floor = state.registry?.critical;
  if (!current || !floor) return false;
  return compareVersions(current, floor) < 0;
}

// A version the publisher has marked unsafe — below the `critical` floor. The CMS
// must not offer to move ONTO one: after a forced security update, the version list
// would otherwise still invite the owner to walk straight back into it.
//
// The build and verified staging paths also check the registry floor.
export function isUnsafeVersion(version: string, state: VersionState): boolean {
  const floor = state.registry?.critical;
  return !!floor && compareVersions(version, floor) < 0;
}

// The commit the broker writes when it force-updates a site (see the broker's
// api/admin/fanout.ts). Recognising it is how the CMS can explain a change the
// owner did not make — otherwise their version silently differs from what they set.
const FORCED_COMMIT = new RegExp(`^security: move ${PACKAGE_NAME} to (\\S+)`);

export function parseForcedUpdate(message: string): string | null {
  return FORCED_COMMIT.exec(message.trim())?.[1] ?? null;
}

/** The forced update that produced the running version, if that's what happened. */
export async function loadForcedUpdate(
  client: GitHubClient,
  current: string | null,
): Promise<{ version: string; date: string | null } | null> {
  if (!current) return null;
  try {
    // Only the newest commit touching package.json on the branch that builds the
    // live site. If the owner has changed their version since, this won't match and
    // no notice is shown — the message must describe the version they're ON.
    const [latest] = await client.listCommits(1, 1, {
      path: "package.json",
      ref: REPO.productionBranch,
    });
    if (!latest) return null;
    const forced = parseForcedUpdate(latest.commit?.message ?? "");
    if (!forced || forced !== current) return null;
    return { version: forced, date: latest.commit?.author?.date ?? null };
  } catch {
    // Explanatory chrome — never break the pane over it.
    return null;
  }
}

// App-wide branch and registry state for software update indicators. Loaded once at boot and
// after an update, exactly like the pending-publish count in ui/staging.ts.
export const versionState = ref<VersionState | null>(null);

export async function refreshVersionState(client: GitHubClient): Promise<void> {
  try {
    versionState.value = await loadVersionState(client);
  } catch {
    // Advisory chrome — never block the CMS on it.
    versionState.value = null;
  }
}

/** Use a released CLI that supports verified staging even on older tenant pins. */
export function stageUpdateCommand(version: string): string {
  if (!isVersion(version)) throw new Error("Choose an exact published version.");
  return `npm exec --yes --ignore-scripts --package=lanza-site@${cmsVersion} -- lanza stage-update ${version}`;
}
