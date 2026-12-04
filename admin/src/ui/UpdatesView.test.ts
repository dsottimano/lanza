import { version as cmsVersion } from "../../../package.json";
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import UpdatesView from './UpdatesView.vue';
import { loadVersionState, versionState, type VersionState } from '../backend/version';
import { type GitHubClient } from '../backend/github';
import { clearError } from '../errors';

vi.mock('../backend/version', async importOriginal => ({
  ...await importOriginal<typeof import('../backend/version')>(),
  loadVersionState: vi.fn(),
}));
const initial: VersionState = {
  live: '0.1.15', staged: '0.1.15', source: null, unmanaged: false, offline: false,
  registry: { latest: '0.1.16', critical: '0.1.15', releases: [{ version: '0.1.16', date: null }] },
};
beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ available: false })));
  vi.mocked(loadVersionState).mockReset().mockResolvedValue(structuredClone(initial));
});
afterEach(() => { vi.unstubAllGlobals(); clearError(); versionState.value = null; });
function setup() {
  const client = { publish: vi.fn(), compare: vi.fn().mockResolvedValue({ status: 'ahead', files: [] }) };
  const wrapper = mount(UpdatesView, { props: { client: client as unknown as GitHubClient } });
  return { wrapper, client };
}
it('prepares a verified staging command without changing drafts or production', async () => {
  const { wrapper, client } = setup(); await flushPromises();
  await wrapper.find('button.btn-primary').trigger('click'); await flushPromises();
  expect(wrapper.get('code').text()).toContain(' -- lanza stage-update 0.1.16');
  expect(client.publish).not.toHaveBeenCalled();
  expect(wrapper.find('a[href="#/publish"]').exists()).toBe(false);
  expect(versionState.value?.staged).toBe('0.1.15');
  wrapper.unmount();
});
it('does not claim the version is current after a failed load; retry recovers', async () => {
  vi.mocked(loadVersionState).mockRejectedValueOnce(new Error('offline'));
  const { wrapper, client } = setup(); await flushPromises();
  expect(wrapper.find('[role="alert"]').text()).toContain('Couldn’t check');
  expect(wrapper.text()).not.toContain('This is the latest version');
  expect(wrapper.find('button.btn-primary').exists()).toBe(false);
  await wrapper.find('[role="alert"] button').trigger('click'); await flushPromises();
  expect(wrapper.find('button.btn-primary').text()).toBe('Prepare 0.1.16');
  expect(client.publish).not.toHaveBeenCalled(); wrapper.unmount();
});
it('distinguishes the running CMS build from both branch pins', async () => {
  vi.mocked(loadVersionState).mockResolvedValue({ ...initial, staged: '0.1.16' });
  const { wrapper } = setup();
  await flushPromises();
  expect(wrapper.text()).toContain(`Running CMS version ${cmsVersion}`);
  expect(wrapper.text()).toContain('Production branch pin0.1.15');
  expect(wrapper.text()).toContain('Draft branch pin 0.1.16');
  wrapper.unmount();
});


it("requests a candidate build for a configured workflow and waits for the resulting pin", async () => {
  const url = "https://github.com/org/site/actions/workflows/lanza-verify-update.yml";
  vi.mocked(fetch).mockResolvedValueOnce(Response.json({ available: true }))
    .mockResolvedValueOnce(Response.json({ actionsUrl: url }, { status: 202 }));
  const { wrapper, client } = setup(); await flushPromises();
  await wrapper.find("button.btn-primary").trigger("click"); await flushPromises();
  expect(fetch).toHaveBeenLastCalledWith("/admin/api/software-update", expect.objectContaining({
    method: "POST", body: JSON.stringify({ version: "0.1.16" }),
  }));
  expect(wrapper.get("a[target=_blank]").attributes("href")).toBe(url);
  expect(client.publish).not.toHaveBeenCalled();
  expect(versionState.value?.staged).toBe("0.1.15");
  wrapper.unmount();
});
