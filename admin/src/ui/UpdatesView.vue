<script setup lang="ts">
import { version as cmsVersion } from "../../../package.json";
import SettingsHeader from "./SettingsHeader.vue";
import { ref, computed, onMounted } from "vue";
import { GitHubClient } from "../backend/github";
import {
  loadVersionState,
  versionState,
  stageUpdateCommand,
  strandsOwner,
  updateAvailable,
  unpublishedSource,
  securityUpdateRequired,
  isUnsafeVersion,
  type VersionState,
} from "../backend/version";
import { reportError } from "../errors";

const props = defineProps<{ client: GitHubClient }>();
const emit = defineEmits<{ (e: "back"): void }>();

const loading = ref(true);
const requesting = ref(false);
const actionsUrl = ref("");
const updateIssue = ref("");
const selectedVersion = ref<string | null>(null);
const state = ref<VersionState | null>(null);
const loadFailed = ref(false);

const current = computed(() => state.value?.staged ?? state.value?.live ?? null);
// This repo IS lanza-site (the release source), so it follows no pin. Not the same
// as unmanaged, and it must be checked FIRST — a source repo has no pin either.
const source = computed(() => state.value?.source ?? null);
const sourceAhead = computed(() => (state.value ? unpublishedSource(state.value) : false));
const hasUpdate = computed(() => (state.value ? updateAvailable(state.value) : false));
const insecure = computed(() => (state.value ? securityUpdateRequired(state.value) : false));
// A pin on staging that production hasn't got yet: chosen but not yet live.
const stagedOnly = computed(
  () => !!state.value?.staged && !!state.value?.live && state.value.staged !== state.value.live,
);

async function refresh() {
  loading.value = true;
  loadFailed.value = false;
  try {
    state.value = await loadVersionState(props.client);
    versionState.value = state.value;
  } catch (e) {
    loadFailed.value = true;
    state.value = null;
    reportError(e, "Couldn't check the software version.");
  } finally {
    loading.value = false;
  }
}

async function prepare(version: string) {
  if (requesting.value || !state.value || isUnsafeVersion(version, state.value)) return;
  if (strandsOwner(version) && !window.confirm("This release predates the Software screen. Continue with a verified downgrade?")) return;
  requesting.value = true;
  actionsUrl.value = "";
  updateIssue.value = "";
  selectedVersion.value = version;
  try {
    const endpoint = "/admin/api/software-update";
    const capability = await fetch(endpoint, { cache: "no-store" });
    // Older deployments and local development may serve HTML for unknown routes.
    if ([403, 404].includes(capability.status) || !capability.headers.get("content-type")?.includes("application/json")) return;
    if (!capability.ok) throw new Error("Could not check the tenant’s update workflow.");
    const status = await capability.json();
    if (!status.available || version.includes("-")) return;
    const response = await fetch(endpoint, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version }),
    });
    const result = await response.json();
    if (response.status !== 202) {
      throw new Error(result.error ?? "The verification workflow could not be requested.");
    }
    actionsUrl.value = result.actionsUrl;
  } catch (error) {
    updateIssue.value = error instanceof Error ? error.message : "Could not request verification.";
  } finally {
    requesting.value = false;
  }
}

function when(date: string | null): string {
  if (!date) return "";
  return new Date(date).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

onMounted(refresh);
</script>

<template>
  <div class="settings-page">
    <SettingsHeader title="Software" @back="$emit('back')">
      <template #actions>
        <button
          v-if="hasUpdate && state?.registry && !isUnsafeVersion(state.registry.latest, state)"
          class="btn btn-primary"
          :disabled="requesting || loading || loadFailed"
          @click="prepare(state.registry.latest)"
        >
          Prepare {{ state.registry.latest }}
        </button>
      </template>
      <template #description><p>
        Your site's code is a package your build installs. You choose when to move to a newer
        version — nothing changes underneath you.
      </p></template>
    </SettingsHeader>

    <main class="settings-body">
      <p class="mb-4 text-sm text-zinc-600">Running CMS version <span class="font-mono">{{ cmsVersion }}</span></p>
      <section v-if="selectedVersion" class="card mb-4 p-6" aria-live="polite">
        <h2 class="font-semibold">Verify version {{ selectedVersion }}</h2>
        <p v-if="requesting">Requesting verification…</p>
        <p v-else-if="actionsUrl" role="status">Verification requested. The workflow stages the update after a successful build.
          <a class="underline" :href="actionsUrl" target="_blank" rel="noopener noreferrer">View build progress and any errors</a>
        </p>
        <template v-else>
          <p v-if="updateIssue" role="alert">{{ updateIssue }}</p>
          <p class="my-2 text-sm">Run this command in your site’s Git checkout, or give it to the teammate who manages your site. It builds a temporary copy of the current drafts and stages the pin and lockfile together after success. Build errors appear in the terminal.</p>
          <code class="block select-all break-words">{{ stageUpdateCommand(selectedVersion) }}</code>
        </template>
        <button class="btn btn-ghost mt-3" @click="refresh">Refresh branch pins</button>
      </section>

      <p v-if="loading" class="text-sm text-zinc-500">Checking your version…</p>

      <p v-else-if="loadFailed" role="alert" class="text-sm text-red-700">
        Couldn’t check the software version.
        <button class="btn btn-ghost" @click="refresh">Try again</button>
      </p>

      <!-- This repo IS lanza-site. Checked before `unmanaged`, which it would
           otherwise match: a source repo holds no pin either. -->
      <div v-else-if="source" class="card p-6">
        <p class="text-sm text-zinc-600">Repository source version</p>
        <p class="font-mono text-2xl text-zinc-900">{{ source }}</p>
        <p class="mt-3 text-sm text-zinc-600">
          This repository <strong>is</strong> Lanza — releases are published from here, so there is
          no version to move to. Every other site updates by pinning a release of it.
        </p>

        <p v-if="state?.offline" class="mt-3 text-sm text-zinc-500">
          Couldn't reach the package registry, so the published version can't be checked right now.
        </p>
        <p v-else-if="sourceAhead" class="mt-3 text-sm text-amber-700">
          Newest published release is
          <span class="font-mono">{{ state?.registry?.latest }}</span
          >, so this source is ahead of every site that pins one. Publishing a release is what
          carries these changes to them.
        </p>
        <p v-else-if="state?.registry?.latest" class="mt-3 text-sm text-zinc-500">
          Newest published release is
          <span class="font-mono">{{ state?.registry?.latest }}</span
          >.
        </p>
      </div>

      <!-- A repo generated before the package split: no dependency to bump. -->
      <div v-else-if="state?.unmanaged" class="card p-6">
        <p class="mb-2 text-sm font-medium text-zinc-900">Updates aren't available for this site</p>
        <p class="text-sm text-zinc-600">
          It was created before Lanza shipped its code as a package, so it holds its own copy and
          can't be updated from here. Newer sites track a package version.
        </p>
      </div>

      <template v-else>
        <a v-if="stagedOnly" href="#/publish" class="btn btn-primary mb-4">Review &amp; publish</a>
        <div class="card mb-4 p-6">
          <p class="text-sm text-zinc-600">Production branch pin</p>
          <p class="font-mono text-2xl text-zinc-900">{{ state?.live ?? "unknown" }}</p>

          <p v-if="state?.staged && state.staged !== state.live" class="mt-3 text-sm text-amber-700">
            Draft branch pin <span class="font-mono">{{ state.staged }}</span>
          </p>

          <p v-if="state?.offline" class="mt-3 text-sm text-zinc-500">
            Couldn't reach the package registry, so newer versions can't be checked right now.
          </p>
          <p v-else-if="current && current === state?.registry?.latest" class="mt-3 text-sm text-emerald-700">
            The selected pin matches the latest release.
          </p>
        </div>

        <div v-if="insecure" class="card mb-4 border-red-200 bg-red-50 p-6">
          <p class="mb-1 text-sm font-medium text-red-900">A security update is available</p>
          <p class="text-sm text-red-800">
            The selected pin is older than the oldest one still considered safe. Update as soon as you
            can. Publishing stays blocked while the selected version is below the security floor.
          </p>
        </div>

        <div v-else-if="hasUpdate" class="card mb-4 p-6">
          <p class="mb-1 text-sm font-medium text-zinc-900">
            Version {{ state?.registry?.latest }} is available
          </p>
          <p class="text-sm text-zinc-600">
            Prepare the update to check it against your current drafts before staging it.
          </p>
        </div>

        <div v-if="state?.registry?.releases.length" class="card p-6">
          <p class="mb-3 text-sm font-medium text-zinc-900">All versions</p>
          <ul class="flex flex-col gap-1">
            <li
              v-for="r in state.registry.releases"
              :key="r.version"
              class="flex items-center gap-3 border-b border-[var(--border)] py-2 text-sm last:border-0"
            >
              <span class="w-20 flex-shrink-0 font-mono text-xs text-zinc-900">{{ r.version }}</span>
              <span class="flex-1 text-xs text-zinc-500">{{ when(r.date) }}</span>
              <span v-if="r.version === current" class="text-xs text-zinc-500">selected</span>
              <!-- Never offer a version below the declared security floor. -->
              <span
                v-else-if="state && isUnsafeVersion(r.version, state)"
                class="text-xs text-red-700"
                title="This version was marked unsafe and can't be selected."
              >
                unsafe
              </span>
              <button
                v-else
                class="btn btn-ghost text-xs"
                :disabled="requesting || loading || loadFailed"
                @click="prepare(r.version)"
              >
                Prepare update
              </button>
            </li>
          </ul>
        </div>
      </template>
    </main>
  </div>
</template>
