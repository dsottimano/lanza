import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import yaml from "js-yaml";

const workflow = yaml.load(readFileSync(new URL("./workflows/lanza-verify-update.yml", import.meta.url), "utf8"));
const authorize = workflow.jobs.prepare.steps[0];
const revision = "a".repeat(40);
const tree = "b".repeat(40);
const blob = "c".repeat(40);
const ref = "git/ref/heads/lanza-access";

test("every update job independently authorizes its actors first", () => {
  for (const job of Object.values(workflow.jobs)) assert.deepEqual(job.steps[0], authorize);
});

test("verified update actor and policy checks", t => {
  const cwd = mkdtempSync(join(tmpdir(), "lanza-authorization-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  writeFileSync(join(cwd, "event"), JSON.stringify({sender: {login: "alice", type: "User"}, repository: {default_branch: "main"}}));
  writeFileSync(join(cwd, "gh"), `#!/usr/bin/env python3
import json, sys
from pathlib import Path
assert sys.argv[1] == "api" and sys.argv[2].startswith("repos/test/site/")
key = sys.argv[2].removeprefix("repos/test/site/")
path = Path("responses")
responses = json.loads(path.read_text())
response = responses[key].pop(0)
path.write_text(json.dumps(responses))
print(json.dumps(response))
`, { mode: 0o755 });

  function check(label, sender, rerunner, admins, allowed, amend = () => {}) {
    const content = Buffer.from(JSON.stringify({version: 1, admins})).toString("base64");
    const head = {ref: "refs/heads/lanza-access", object: {type: "commit", sha: revision}};
    const responses = {
      "collaborators/alice/permission": [{permission: sender}],
      "collaborators/bob/permission": [{permission: rerunner}],
      [ref]: [head, structuredClone(head)],
      [`git/commits/${revision}`]: [{sha: revision, tree: {sha: tree}}],
      [`git/trees/${tree}`]: [{sha: tree, truncated: false, tree: [
        {path: "policy.json", type: "blob", mode: "100644", size: Buffer.from(content, "base64").length, sha: blob},
      ]}],
      [`git/blobs/${blob}`]: [{sha: blob, encoding: "base64", content}],
    };
    amend(responses);
    writeFileSync(join(cwd, "responses"), JSON.stringify(responses));
    const result = spawnSync("bash", ["-eu", "-c", authorize.run], {
      cwd, encoding: "utf8", env: { ...process.env, PATH: cwd + ":" + process.env.PATH,
        GITHUB_REPOSITORY: "test/site", GITHUB_EVENT_PATH: join(cwd, "event"),
        GITHUB_ACTOR: "alice", GITHUB_TRIGGERING_ACTOR: "bob", LANZA_SITE_ADMINS: "alice,bob" },
    });
    assert.equal(result.status === 0, allowed, label + "\n" + result.stderr);
  }

  check("native recovery", "admin", "admin", [], true, r => delete r[ref]);
  check("writer and maintainer", "write", "maintain", ["Alice", "BOB"], true);
  check("mixed authority", "admin", "write", ["bob"], true);
  check("revoked sender", "write", "admin", [], false);
  check("unlisted rerunner", "admin", "maintain", ["alice"], false);
  check("listed reader", "read", "admin", ["alice"], false);
  check("legacy-only writer", "write", "admin", [], false, r => delete r[ref]);
  check("malformed list", "write", "admin", ["alice", "bad--login"], false);
  check("invalid version", "write", "admin", ["alice"], false, r => {
    r[`git/blobs/${blob}`][0].content = Buffer.from('{"version":true,"admins":["alice"]}').toString("base64");
  });
  check("wrong ref", "write", "admin", ["alice"], false, r => { r[ref][0].ref = "refs/heads/staging"; });
  check("policy moved", "write", "admin", ["alice"], false, r => { r[ref][1].object.sha = "d".repeat(40); });
  check("wrong commit", "write", "admin", ["alice"], false, r => { r[`git/commits/${revision}`][0].sha = tree; });
  check("symlink", "write", "admin", ["alice"], false, r => { r[`git/trees/${tree}`][0].tree[0].mode = "120000"; });
});
