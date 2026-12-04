// Run in a trusted tenant checkout using the owner's existing Git access.
// The tested commit has exactly one parent: the staging tip fetched below.
import { execFileSync } from "node:child_process";
import { lstatSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compareVersions, isVersion } from "./release-version.mjs";

export function stageUpdate(version) {
  if (!isVersion(version)) {
    throw new Error("Choose an exact published Lanza version.");
  }
  function git(args, cwd = process.cwd()) {
    return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();
  }
  git(["fetch", "origin", "refs/heads/staging"]);
  const base = git(["rev-parse", "FETCH_HEAD^{commit}"]);
  const temporary = mkdtempSync(join(tmpdir(), "lanza-update-"));
  const candidate = join(temporary, "site");
  const json = path => JSON.parse(readFileSync(join(candidate, path), "utf8"));
  let added = false;
  try {
    git(["worktree", "add", "--detach", candidate, base]);
    added = true;
    for (const name of ["package.json", "package-lock.json"]) {
      const file = lstatSync(join(candidate, name), { throwIfNoEntry: false });
      if (file && !file.isFile()) throw new Error(`${name} must be a regular file.`);
    }
    if (lstatSync(join(candidate, "npm-shrinkwrap.json"), { throwIfNoEntry: false })) {
      throw new Error("This site uses npm-shrinkwrap.json. Its dependency update needs a shrinkwrap-aware build.");
    }
    const manifest = json("package.json");
    if (!manifest.dependencies?.["lanza-site"] || !manifest.scripts?.build) {
      throw new Error("The staging branch must declare a lanza-site dependency and a build script.");
    }
    const npm = (args, capture = false) => {
      const executable = process.env.npm_execpath;
      const command = executable ? process.execPath : "npm";
      return execFileSync(command, executable ? [executable, ...args] : args, {
        cwd: candidate, encoding: "utf8", stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
      });
    };
    const tags = JSON.parse(npm(["view", "lanza-site", "dist-tags", "--json", "--prefer-online",
      "--registry=https://registry.npmjs.org"], true));
    if (isVersion(tags.critical) && compareVersions(version, tags.critical) < 0) {
      throw new Error(`Version ${version} is below the security floor ${tags.critical}.`);
    }
    const registry = "--registry=https://registry.npmjs.org";
    const dist = JSON.parse(npm(["view", `lanza-site@${version}`, "dist", "--json", "--prefer-online", registry], true));
    if (typeof dist.integrity !== "string" || !dist.integrity.startsWith("sha512-")) {
      throw new Error("The public release is missing its SHA-512 integrity value.");
    }
    npm(["install", registry, "--engine-strict", "--package-lock-only", "--package-lock=true", "--ignore-scripts", "--save-exact", "--no-audit", "--no-fund", `lanza-site@${version}`]);
    const lock = json("package-lock.json");
    if (json("package.json").dependencies["lanza-site"] !== version ||
        lock.packages?.["node_modules/lanza-site"]?.version !== version) {
      throw new Error("The manifest and lockfile must both resolve the requested version.");
    }
    const resolved = lock.packages["node_modules/lanza-site"];
    if (resolved.link || (resolved.resolved && resolved.resolved !== dist.tarball) ||
        (resolved.integrity && resolved.integrity !== dist.integrity)) {
      throw new Error("The selected dependency must match the public npm release.");
    }
    if (!resolved.integrity) {
      resolved.integrity = dist.integrity;
      writeFileSync(join(candidate, "package-lock.json"), JSON.stringify(lock, null, 2) + "\n");
    }
    git(["add", "--", "package.json", "package-lock.json"], candidate);
    if (git(["diff", "--name-only"], candidate) || git(["ls-files", "--others", "--exclude-standard"], candidate)) {
      throw new Error("The update changed files outside the package manifest and lockfile. Review them separately.");
    }
    if (!git(["diff", "--cached", "--name-only"], candidate)) {
      console.log(`Staging already pins and locks lanza-site ${version}.`);
      return;
    }
    git(["commit", "-m", `lanza: verify lanza-site ${version} against staging`], candidate);
    const tested = git(["rev-parse", "HEAD"], candidate);
    npm(["ci", registry, "--engine-strict", "--ignore-scripts", "--no-audit", "--no-fund"]);
    if (json("node_modules/lanza-site/package.json").version !== version) {
      throw new Error("The clean install did not resolve the requested version.");
    }
    if (manifest.scripts["check:site"]) npm(["run", "check:site"]);
    npm(["run", "build"]);
    if (git(["rev-parse", `${tested}^`], candidate) !== base) {
      throw new Error("The candidate must descend directly from the reviewed staging commit.");
    }
    // The lease compares the remote tip atomically. The single-parent check
    // above guarantees this specific update can only fast-forward that tip.
    git(["push", `--force-with-lease=refs/heads/staging:${base}`, "origin", `${tested}:refs/heads/staging`], candidate);
    console.log(`Verified lanza-site ${version} on staging at ${tested}. Open Review & publish in the CMS.`);
  } finally {
    try {
      if (added) git(["worktree", "remove", "--force", candidate]);
    } finally {
      rmSync(temporary, { recursive: true, force: true });
    }
  }
}
