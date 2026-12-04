import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../bin/lanza.mjs", import.meta.url));
for (const scenario of ["success", "build failure", "draft changed", "below floor"]) {
  test(`stage-update: ${scenario}`, t => {
    const root = mkdtempSync(join(tmpdir(), "test-stage-update-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const tenant = join(root, "tenant");
    mkdirSync(tenant);
    const git = (...args) => execFileSync("git", args, { cwd: tenant, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
    git("init", "-q", "-b", "staging");
    git("config", "user.email", "test@example.invalid");
    git("config", "user.name", "Fixture");
    writeFileSync(join(tenant, "package.json"), JSON.stringify({
      dependencies: { "lanza-site": "1.0.0" }, scripts: { build: "lanza build" },
    }));
    git("add", "package.json");
    git("commit", "-qm", "initial draft");
    git("init", "--bare", "-q", join(root, "origin"));
    git("remote", "add", "origin", join(root, "origin"));
    git("push", "origin", "staging");
    const original = git("rev-parse", "HEAD");
    const mockNpm = join(root, "npm.mjs");
    writeFileSync(mockNpm, `
      import fs from 'node:fs';
      import {execFileSync} from 'node:child_process';
      const scenario = process.env.UPDATE_TEST_CASE;
      const version = "2.0.0";
      const pkg = JSON.parse(fs.readFileSync("package.json"));
      const git = args => execFileSync("git", args, {cwd:process.env.UPDATE_TEST_TENANT});
      switch(process.argv[2]) {
        case "view":
          console.log(JSON.stringify(process.argv.includes("dist") ? {integrity:"sha512-fixture"} :
            {critical:scenario==="below floor"?"3.0.0":"1.0.0"}));
          break;
        case "install":
          pkg.dependencies["lanza-site"] = version;
          fs.writeFileSync("package.json",JSON.stringify(pkg));
          fs.writeFileSync("package-lock.json",JSON.stringify({packages:{"node_modules/lanza-site":{version}}}));
          break;
        case "ci":
          fs.mkdirSync("node_modules/lanza-site",{recursive:true});
          fs.writeFileSync("node_modules/lanza-site/package.json",JSON.stringify({version}));
          break;
        case "run":
          if(scenario === "build failure") {console.error("templates/home/fields.json page-body");process.exit(1);}
          if(scenario === "draft changed") {
            git(["commit","--allow-empty","-m","CMS edit"]);git(["push","origin","staging"]);
          }
          break;
        default: process.exit(2);
      }
    `);
    const run = spawnSync(process.execPath, [cli, "stage-update", "2.0.0"], {
      cwd: tenant, encoding: "utf8", env: { ...process.env, npm_execpath: mockNpm, UPDATE_TEST_CASE: scenario, UPDATE_TEST_TENANT: tenant },
    });
    const tip = git("ls-remote", "origin", "refs/heads/staging").split("\t")[0];
    if (scenario === "success") {
      assert.equal(run.status, 0, run.stderr);
      assert.equal(git("rev-parse", tip + "^"), original);
      assert.equal(git("diff", "--name-only", original, tip), "package-lock.json\npackage.json");
    } else {
      assert.notEqual(run.status, 0);
      assert.equal(tip, scenario === "draft changed" ? git("rev-parse", "HEAD") : original);
      if (scenario === "build failure") assert.match(run.stderr, /fields.json page-body/);
    }
    assert.equal(git("status", "--porcelain"), "");
    assert.equal(git("worktree", "list", "--porcelain").split("worktree ").length - 1, 1);
  });
}
