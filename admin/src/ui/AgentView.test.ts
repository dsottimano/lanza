import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import AgentView from "./AgentView.vue";

afterEach(() => vi.unstubAllGlobals());

it("retrieves an approved pending code from a reopened panel without starting another flow", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ status: "ok", token: "fixture", ready: true }));
  vi.stubGlobal("fetch", fetch);
  const view = mount(AgentView);
  await view.get("button.btn-ghost").trigger("click");
  await flushPromises();
  expect(fetch.mock.calls.map(([path]) => path)).toEqual(["/admin/api/auth/agent/poll"]);
  expect(view.text()).toContain("Authorization: Bearer fixture");
  expect(view.text()).toContain("Copy Claude Code command");
  view.unmount();
});

it("offers a fresh code when the pending authorization has expired", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ status: "restart" }, { status: 400 })));
  const view = mount(AgentView);
  await view.get("button.btn-ghost").trigger("click");
  await flushPromises();
  expect(view.text()).toContain("Get a new GitHub code");
  expect(view.text()).not.toContain("Copy Claude Code command");
  view.unmount();
});
