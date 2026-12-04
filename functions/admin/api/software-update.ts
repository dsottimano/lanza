import repo from "../../../lanza.config.json";
import { mayAdministerSite, type Role } from "../../_lib/roles";
import { ContentClient } from "../../_lib/lanza-content";
import { readAccessPolicy } from "../../_lib/access-policy";

const repository = `${repo.owner}/${repo.name}`;
const workflow = "lanza-verify-update.yml";
const workflowPath = `.github/workflows/${workflow}`;
const actionsUrl = `https://github.com/${repository}/actions/workflows/${workflow}`;
const json = (status: number, body: unknown) => Response.json(body, {
  status, headers: { "Cache-Control": "no-store" },
});
const exactVersion = (v: unknown): v is string =>
  typeof v === "string" && /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(v);

async function versionInput(request: Request): Promise<string | Response> {
  const reader = request.body?.getReader();
  if (!reader) return json(400, { error: "Expected a version." });
  const decoder = new TextDecoder();
  let body = "";
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 1024) {
        await reader.cancel();
        return json(413, { error: "Request too large." });
      }
      body += decoder.decode(value, { stream: true });
    }
    const input = JSON.parse(body + decoder.decode());
    if (input && Object.keys(input).length === 1 && exactVersion(input.version)) return input.version;
  } catch {
    return json(400, { error: "Invalid JSON request." });
  } finally {
    reader.releaseLock();
  }
  return json(400, { error: "Supply only an exact numeric release version." });
}

export async function onRequest({ request, data }: {
  request: Request; data?: { token?: string | null; role?: Role; delegated?: boolean; login?: string | null };
}): Promise<Response> {
  if (!data?.token) return json(401, { error: "Sign in again." });
  if (data.role !== "owner") return json(403, { error: "Site administrator required." });
  const post = request.method === "POST";
  if (!post && request.method !== "GET") return json(405, { error: "Method not allowed." });
  if (post && request.headers.get("Origin") !== new URL(request.url).origin)
    return json(403, { error: "Same-origin request required." });

  const github = (path: string, payload?: unknown) => fetch(`https://api.github.com/repos/${repository}${path}`, {
    redirect: "error", signal: AbortSignal.timeout(8000),
    headers: { Authorization: `Bearer ${data.token}`, "User-Agent": "lanza-site",
      Accept: "application/vnd.github+json", "Content-Type": "application/json" },
    method: payload ? "POST" : "GET", body: payload ? JSON.stringify(payload) : undefined,
  });
  const unavailable = (reason: string) => json(post ? 409 : 200, { available: false, reason, fallback: "cli" });
  const upstream = () => json(503, { error: "Could not verify update availability. Check GitHub access and retry." });
  try {
    const version = post ? await versionInput(request) : null;
    if (version instanceof Response) return version;
    const metadata = await github("");
    if (!metadata.ok) return upstream();
    const details = await metadata.json();
    if (!mayAdministerSite(details.permissions, data.delegated)) return json(403, { error: "Site administrator required." });
    if (details.permissions.admin !== true) {
      const policy = await readAccessPolicy(new ContentClient(repo, data.token));
      if (policy.source === "legacy") return unavailable("checkout_required_for_legacy_grant");
      if (!data.login || !policy.logins.includes(data.login.toLowerCase())) {
        return json(403, { error: "Site administrator access revoked." });
      }
    }
    if (details.default_branch !== "main") return unavailable("default_branch");
    const file = await github(`/contents/${workflowPath}?ref=main`);
    if (file.status === 404) return unavailable("workflow_missing");
    if (!file.ok) return upstream();
    if ((await file.json()).type !== "file") return unavailable("workflow_missing");
    // Contents permission covers both the workflow file and repository dispatch.
    // Inspect its enabled state when the app also has Actions read permission.
    const registration = await github(`/actions/workflows/${workflow}`);
    if (registration.ok) {
      const registered = await registration.json();
      if (registered.path !== workflowPath || registered.state !== "active") return unavailable("workflow_inactive");
    } else if (![403, 404].includes(registration.status)) {
      return upstream();
    }
    if (version === null) return json(200, { available: true, actionsUrl });

    const registry = await fetch("https://registry.npmjs.org/lanza-site", {
      headers: { Accept: "application/vnd.npm.install-v1+json" }, redirect: "error", signal: AbortSignal.timeout(8000),
    });
    if (!registry.ok) throw new Error("registry");
    const manifest = await registry.json();
    const tags = manifest["dist-tags"];
    if (!tags || typeof tags !== "object" || Array.isArray(tags) || !manifest.versions) throw new Error("registry");
    if (!Object.hasOwn(manifest.versions, version)) return json(400, { error: "Unknown release." });
    if (Object.hasOwn(tags, "critical")) {
      if (!exactVersion(tags.critical)) throw new Error("registry");
      const target = version.split(".").map(BigInt);
      const floor = tags.critical.split(".").map(BigInt);
      const difference = target.findIndex((n, i) => n !== floor[i]);
      if (difference >= 0 && target[difference] < floor[difference])
        return json(400, { error: "Release is below the critical floor." });
    }
    const ref = await github("/git/ref/heads/staging");
    if (ref.status === 404) return json(409, { error: "The staging branch is missing." });
    if (!ref.ok) return upstream();
    const head = await ref.json();
    const stagingSha = head.object?.sha;
    if (head.ref !== "refs/heads/staging" || head.object?.type !== "commit" ||
        typeof stagingSha !== "string" || !/^[0-9a-f]{40}$/.test(stagingSha)) return upstream();
    const dispatch = await github("/dispatches", {
      event_type: "lanza-verify-update", client_payload: { version, stagingSha },
    });
    if (dispatch.status !== 204) return upstream();
    return json(202, { version, stagingSha, actionsUrl });
  } catch {
    return json(503, { error: "Update service unavailable. Check Actions before retrying." });
  }
}
