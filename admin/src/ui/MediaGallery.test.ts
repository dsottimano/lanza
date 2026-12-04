import { expect, it, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import MediaGallery from "./MediaGallery.vue";
import type { GitHubClient } from "../backend/github";

it("searches and selects a nested public image using its encoded site path", async () => {
  const getTree = vi.fn()
    .mockResolvedValueOnce({ tree: [{ type: "tree", path: "public", sha: "public-tree" }] })
    .mockResolvedValueOnce({ tree: ["media/My photo.png", "images/uploads/cat.jpg", "media/bad.svg", "admin/icon.png"].map(path => ({ path, type: "blob", mode: "100644" })) });
  const wrapper = mount(MediaGallery, { props: { client: { getTree } as unknown as GitHubClient, picker: true } });
  await flushPromises();
  expect(wrapper.findAll("img")).toHaveLength(2);
  await wrapper.get("input[type=search]").setValue("My photo");
  await wrapper.get("button").trigger("click");
  expect(wrapper.emitted("select")).toEqual([["/media/My%20photo.png"]]);
  expect(getTree.mock.calls).toEqual([["staging", false], ["public-tree"]]);
  wrapper.unmount();
});
