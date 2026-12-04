<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import type { GitHubClient } from "../backend/github";
import { listMedia } from "../backend/media";
import { stagingOrigin } from "../backend/site-urls";
import { useImageUpload } from "../fields/useImageUpload";
import { access } from "../backend/access";

const props = defineProps<{ client: GitHubClient; picker?: boolean }>();
const emit = defineEmits<{ select: [url: string] }>();
const paths = ref<string[]>([]);
const query = ref("");
const error = ref("");
const loading = ref(true);
const limit = ref(60);
const filtered = computed(() => paths.value.filter(url => decodeURIComponent(url).toLowerCase().includes(query.value.trim().toLowerCase())));
const { pick, uploading } = useImageUpload(props.client);
async function load() {
  loading.value = true;
  error.value = "";
  try { paths.value = await listMedia(props.client); }
  catch { error.value = "Could not load the media gallery."; }
  finally { loading.value = false; }
}
function upload(event: Event) {
  pick(event, url => {
    if (props.picker) emit("select", url);
    else { paths.value = [url, ...paths.value.filter(path => path !== url)]; query.value = ""; }
  }, err => { error.value = err instanceof Error ? err.message : "Upload failed."; });
}
onMounted(load);
</script>
<template>
  <section class="mx-auto max-w-6xl p-6">
    <h1 class="mb-4 text-2xl font-bold">Media</h1>
    <div class="mb-5 flex flex-wrap gap-3">
      <input v-model="query" type="search" aria-label="Search images" placeholder="Search images" class="input flex-1" @input="limit = 60" />
      <label v-if="access.role !== 'viewer'" class="btn btn-ghost cursor-pointer">{{ uploading ? "Uploading…" : "Upload image" }}
        <input class="sr-only" type="file" accept="image/*" :disabled="uploading" @change="upload" />
      </label>
    </div>
    <p v-if="error" role="alert">{{ error }} <button type="button" @click="load">Retry</button></p>
    <p v-if="loading" role="status">Loading images…</p>
    <p v-else-if="!filtered.length && !error">{{ query ? "No matching images." : "No images yet." }}</p>
    <div class="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-3">
      <component :is="picker ? 'button' : 'figure'" v-for="url in filtered.slice(0,limit)" :key="url" :type="picker ? 'button' : undefined" class="min-w-0 rounded border p-2 text-left" @click="picker && emit('select', url)">
        <img loading="lazy" :src="(stagingOrigin ?? '') + url" alt="" class="h-24 w-full object-contain" />
        <span class="block break-all text-xs">{{ decodeURIComponent(url) }}</span>
      </component>
    </div>
    <button v-if="filtered.length > limit" type="button" class="btn btn-ghost mt-4" @click="limit += 60">Show more images</button>
  </section>
</template>
