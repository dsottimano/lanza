#!/usr/bin/env node
// lanza-site build tool. A tenant repo's package.json runs `lanza build` /
// `lanza dev`; this drives the code (shipped in this package) against the
// tenant's content + data (the current working directory).
//
//   lanza build → codegen (content.config.ts, _redirects) then `astro build`
//   lanza dev   → codegen then `astro dev`
//
// Codegen reads tenant data from cwd and writes content.config.ts into the
// package's srcDir; see scripts/gen-*.mjs. Astro runs from cwd (the project
// root) with the package's astro binary and config factory (astro-config.mjs).
import { buildPlugins } from "../scripts/build-plugins.mjs";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { checkFloor } from "../scripts/check-floor.mjs";

const require = createRequire(import.meta.url);

// bin/ sits directly under the package root.
const PKG_ROOT = fileURLToPath(new URL("..", import.meta.url));

function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: "inherit", cwd: process.cwd() });
  if (r.error) {
    console.error(`lanza: failed to run ${cmd}: ${r.error.message}`);
    process.exit(1);
  }
  if (r.status !== 0) process.exit(r.status ?? 1);
}

const mode = process.argv[2];
if (mode === "stage-update") {
  try {
    const { stageUpdate } = await import("../scripts/stage-update.mjs");
    stageUpdate(process.argv[3]);
  } catch (error) {
    console.error(`lanza: ${error.message}`);
    process.exit(1);
  }
  process.exit(0);
}
if (mode !== "build" && mode !== "dev") {
  console.error("usage: lanza build | dev | stage-update <version>");
  process.exit(2);
}

// Without an astro.config that calls lanzaConfig(), Astro never learns srcDir is
// this package: it finds no src/pages, builds ZERO pages, and exits 0. That
// "success" would deploy an empty site over a live one, so fail loudly instead.
if (!["mjs", "js", "ts", "mts"].some((e) => existsSync(join(process.cwd(), `astro.config.${e}`)))) {
  console.error(
    "lanza: no astro.config.* in this directory.\n" +
      'Create one containing:\n\n  import { lanzaConfig } from "lanza-site/astro";\n  export default lanzaConfig();\n',
  );
  process.exit(1);
}

// A version the publisher has marked unsafe does not get to deploy. `dev` is
// exempt: refusing to run locally would stop someone from doing the very edit that
// fixes it. See scripts/check-floor.mjs for why this fails OPEN on anything it
// cannot answer definitively.
if (mode === "build") {
  const refusal = await checkFloor(PKG_ROOT);
  if (refusal) {
    console.error(refusal);
    process.exit(1);
  }
}

// Refuse schema/template drift before generating or deploying public output.
if (mode === "build") run(process.execPath, [join(PKG_ROOT, "scripts/validate-site.mjs")]);

// Codegen (content model → Zod config; collection routes → .astro pages; redirect
// rules → _redirects). Routes come AFTER the content config: a route is only
// meaningful for a collection Astro already knows about.
run(process.execPath, [join(PKG_ROOT, "scripts/gen-content-config.mjs")]);
run(process.execPath, [join(PKG_ROOT, "scripts/gen-routes.mjs")]);
run(process.execPath, [join(PKG_ROOT, "scripts/gen-redirects.mjs")]);

// Validate tenant extensions before the public build.
await buildPlugins(process.cwd());

// Astro, resolved wherever npm hoisted it (usually the tenant's node_modules, not
// a fixed path under the package), run rooted at the tenant cwd.
const astroBin = join(dirname(require.resolve("astro/package.json")), "bin/astro.mjs");
run(process.execPath, [astroBin, mode]);

// After a build, overlay the tenant's own public/ (media uploads + the generated
// _redirects) onto the output. Astro's publicDir points at the PACKAGE's public/
// (platform assets + prebuilt admin), so this merge is what brings the tenant's
// files in. In the monorepo dogfood cwd/public IS the package public/, so this
// re-copies the same files — a harmless no-op.
if (mode === "build") {
  const tenantPublic = join(process.cwd(), "public");
  const dist = join(process.cwd(), "dist");
  if (existsSync(tenantPublic)) {
    cpSync(tenantPublic, dist, { recursive: true });
  }

  // External tenants deploy Pages Functions from their REPO ROOT, but the function
  // code ships in lanza-site. Copy functions/ into the tenant root so Pages
  // compiles it. functions/ is pure package code (per-tenant identity lives in the
  // repo-root lanza.config.json, not here), so overwriting on every build is safe.
  // Skip in the monorepo dogfood (package === cwd → functions are already at root).
  if (realpathSync(PKG_ROOT) !== realpathSync(process.cwd())) {
    const pkgFns = join(PKG_ROOT, "functions");
    if (existsSync(pkgFns)) cpSync(pkgFns, join(process.cwd(), "functions"), { recursive: true });
    // Re-generate AFTER copying shared code so tenant plugins survive upgrades.
    await buildPlugins(process.cwd());

    // functions/_lib/mcp-core.ts imports `../../frontend/lib/*` — the render side's
    // own predicates for what a brand value and a link may be, imported rather than
    // restated so the writer cannot drift from the renderer. In the monorepo that
    // path resolves at the repo root; copied into a TENANT root it does not, because
    // the tenant has no frontend/. Cloudflare then fails the whole build and keeps
    // serving the previous version — silently, which is how this shipped in 0.1.12
    // and broke every tenant that bumped to it. So the lib comes along.
    const pkgLib = join(PKG_ROOT, "frontend", "lib");
    if (existsSync(pkgLib)) cpSync(pkgLib, join(process.cwd(), "frontend", "lib"), { recursive: true });
  }
}
