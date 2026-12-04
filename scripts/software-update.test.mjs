import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { onRequest } from "../functions/admin/api/software-update.ts";

const original = globalThis.fetch;
afterEach(() => { globalThis.fetch = original; });
const sha = "a".repeat(40);
const workflow = ".github/workflows/lanza-verify-update.yml";
const owner = { token: "current-token", role: "owner" };
const url = "https://tenant.example/admin/api/software-update";
function request(method, input, data = owner, origin = new URL(url).origin) {
  return onRequest({ data, request: new Request(url, {
    method, headers: { Origin: origin }, body: input === undefined ? undefined : JSON.stringify(input),
  }) });
}
function fixture(overrides = {}) {
  const writes = [];
  globalThis.fetch = async (url, init) => {
    const u = new URL(url);
    if (u.hostname === "registry.npmjs.org") {
      assert.equal(init.headers.Authorization, undefined);
      assert.equal(u.pathname, "/lanza-site");
      return Response.json({ versions: { "1.10.0": {}, "1.2.0": {} }, "dist-tags": { critical: "1.9.0" } });
    }
    assert.equal(u.origin, "https://api.github.com");
    assert.equal(init.headers.Authorization, "Bearer current-token");
    const path = u.pathname.split("/").slice(4).join("/") + u.search;
    if (overrides[path]) return overrides[path]();
    switch (path) {
      case "": return Response.json({ permissions: { admin: true }, default_branch: "main" });
      case "contents/" + workflow + "?ref=main": return Response.json({ type: "file" });
      case "actions/workflows/lanza-verify-update.yml": return Response.json({ path: workflow, state: "active" });
      case "git/ref/heads/staging": return Response.json({ ref: "refs/heads/staging", object: { type: "commit", sha } });
      case "dispatches":
        assert.equal(init.method, "POST");
        writes.push(JSON.parse(init.body));
        return new Response(null, { status: 204 });
      default: throw new Error(path);
    }
  };
  return writes;
}
test("available workflow queues exactly the verified release and staging revision", async () => {
  const writes = fixture();
  const status = await request("GET");
  const { available, actionsUrl } = await status.json();
  assert.equal(available, true);
  assert.match(actionsUrl, /\/actions\/workflows\/lanza-verify-update\.yml$/);
  assert.equal(writes.length, 0);
  const res = await request("POST", { version: "1.10.0" });
  assert.equal(res.status, 202);
  assert.deepEqual(await res.json(), { version: "1.10.0", stagingSha: sha, actionsUrl });
  assert.deepEqual(writes, [{ event_type: "lanza-verify-update", client_payload: { version: "1.10.0", stagingSha: sha } }]);
});
test("requires verified site administrator and exact write origin", async () => {
  const writes = fixture({ "": () => Response.json({ permissions: { admin: false } }) });
  assert.equal((await request("GET", undefined, {})).status, 401);
  for (const data of [{ ...owner, delegated: true }, { ...owner, role: "editor" }, owner])
    assert.equal((await request("GET", undefined, data)).status, 403);
  assert.equal((await request("POST", {}, owner, "https://other.example")).status, 403);
  assert.equal((await request("POST", {}, owner, "")).status, 403);
  assert.equal((await request("DELETE")).status, 405);
  assert.equal(writes.length, 0);
});
test("rejects extra parameters, tags, unpublished or unsafe versions and oversized input", async () => {
  const writes = fixture();
  for (const body of [{version:"1.10.0", stagingSha:sha}, {version:"latest"}, {version:"1.0.0"}, {version:"1.2.0"}])
    assert.equal((await request("POST", body)).status, 400);
  assert.equal((await request("POST", { version:"1".repeat(2000) })).status, 413);
  assert.equal(writes.length, 0);
});
test("missing workflow offers CLI fallback and never dispatches", async () => {
  const writes = fixture({ ["contents/" + workflow + "?ref=main"]: () => new Response(null, {status:404}) });
  for (const [method, expected] of [["GET",200],["POST",409]]) {
    const res = await request(method, method === "POST" ? {version:"1.10.0"} : undefined);
    assert.equal(res.status, expected);
    assert.deepEqual(await res.json(), { available:false, reason:"workflow_missing", fallback:"cli" });
  }
  assert.equal(writes.length, 0);
});
test("invalid staging reference fails closed", async () => {
  const writes = fixture({ "git/ref/heads/staging": () => Response.json({object:{sha}}) });
  assert.equal((await request("POST", {version:"1.10.0"})).status, 503);
  assert.equal(writes.length, 0);
});

test("can dispatch an installed workflow with the standard Contents permission", async () => {
  const writes = fixture({ "actions/workflows/lanza-verify-update.yml": () => new Response(null, { status: 403 }) });
  assert.equal((await request("POST", { version: "1.10.0" })).status, 202);
  assert.equal(writes.length, 1);
});

test("verified delegated writers can queue a build and revocation stops dispatch", async () => {
  const login = "writer";
  let admins = [login];
  const delegate = { ...owner, delegated: true, login };
  const writes = fixture({
    "": () => Response.json({ permissions: { push: true }, default_branch: "main" }),
    "git/ref/heads/lanza-access": () => Response.json({ ref: "refs/heads/lanza-access", object: { type: "commit", sha } }),
    [`contents/policy.json?ref=${sha}`]: () => Response.json({
      type: "file", encoding: "base64", content: btoa(JSON.stringify({ version: 1, admins })),
    }),
  });
  assert.equal((await request("POST", { version: "1.10.0" }, delegate)).status, 202);
  admins = [];
  assert.equal((await request("POST", { version: "1.10.0" }, delegate)).status, 403);
  assert.equal(writes.length, 1);
});
