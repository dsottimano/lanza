<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from "vue";
import type { GitHubClient } from "../backend/github";
import RichEditor from "./RichEditor.vue";
import { losesMarkup, previewDocument, replacePassages, sourceRegions, type Passage } from "./preserved-html";

const props = withDefaults(defineProps<{ initialHtml?: string; client?: GitHubClient; showInspector?: boolean; showAgentOrigin?: boolean }>(), { initialHtml: "<p></p>" });
const emit = defineEmits<{ change: []; invalid: [message: string] }>();
const rich = shallowRef<InstanceType<typeof RichEditor>>();
const mode = ref<"rich" | "preserved" | "source">("rich");
const source = ref(props.initialHtml);
const generation = ref(0);
const changes = new Map<number, { end: number; text: string }>();
const regions = computed(() => sourceRegions(source.value));
const editedRich = ref(false);
const preview = ref(false);
const previewHtml = computed(() => previewDocument(source.value));
const editor = computed(() => mode.value === "rich" ? rich.value?.editor : undefined);
const sourceInput = ref<HTMLTextAreaElement>();

watch(() => rich.value?.editor, instance => {
  if (instance && mode.value === "rich" && losesMarkup(source.value, instance.getHTML())) mode.value = "preserved";
}, { flush: "sync" });

function getHTML() {
  if (mode.value === "preserved") return replacePassages(source.value, changes);
  if (mode.value === "rich" && editedRich.value && rich.value?.editor) return rich.value.getHTML();
  return source.value;
}
function setHTML(html: string) {
  source.value = html;
  changes.clear();
  editedRich.value = false;
  preview.value = false;
  generation.value++;
  mode.value = "rich";
}
function changePassage(passage: Passage, value: string) {
  if (value === passage.text) changes.delete(passage.start);
  else changes.set(passage.start, { end: passage.end, text: value });
  emit("change");
}
function toggleSource() {
  if (mode.value === "source") return setHTML(source.value);
  source.value = getHTML();
  changes.clear();
  mode.value = "source";
  nextTick(() => sourceInput.value?.focus());
}
function focus() {
  if (mode.value === "rich") rich.value?.focus();
  else if (mode.value === "source") sourceInput.value?.focus();
}
defineExpose({ editor, getHTML, setHTML, focus, link: () => rich.value?.link() });
</script>

<template>
  <div>
    <RichEditor v-if="mode === 'rich'" :key="generation" ref="rich" :initial-html="source" :client="client"
      :show-agent-origin="showAgentOrigin" :show-inspector="false" @invalid="mode = 'preserved'"
      @change="editedRich = true; emit('change')" />
    <div v-if="mode === 'source'" class="source-pane">
      <label>Body HTML<textarea ref="sourceInput" v-model="source" spellcheck="false" @input="emit('change')" /></label>
      <button type="button" class="btn btn-ghost" :aria-expanded="preview" @click="preview = !preview">{{ preview ? 'Hide preview' : 'Preview HTML' }}</button>
      <iframe v-if="preview" title="Body HTML preview" sandbox="" :srcdoc="previewHtml" class="w-full min-h-80" />
    </div>
    <div v-if="mode === 'preserved'" class="preserved-prose">
      <div v-for="(region, i) in regions" :key="generation + '-' + i" :class="{ heading: region.heading }">
        <span v-if="!region.passages.length" class="protected-html">{{ region.label }}</span>
        <template v-for="part in region.passages" :key="part.start">
          <span contenteditable="plaintext-only" role="textbox" :aria-label="region.label"
            @input="changePassage(part, ($event.currentTarget as HTMLElement).innerText ?? ($event.currentTarget as HTMLElement).textContent ?? '')">{{ part.text }}</span>
        </template>
      </div>
    </div>
    <button type="button" class="btn btn-ghost mt-4" @click="toggleSource">{{ mode === 'source' ? 'Visual editor' : 'Edit HTML' }}</button>
  </div>
</template>

<style scoped>
.source-pane textarea { display:block; width:100%; min-height:24rem; padding:1rem; font: .9rem/1.6 monospace; border:1px solid var(--border); }
.preserved-prose { max-width:46rem; margin:auto; font:1.25rem/1.75 var(--font-body); white-space:pre-wrap; }
.preserved-prose > div { margin:.8em 0; }
.heading { font-size:1.5em; font-weight:700; }
.protected-html { display:block; border:1px solid var(--border); padding:.6rem 1rem; font: .9rem/1.4 var(--font-body); }
[contenteditable]:focus { outline:none; }
.preserved-prose > div:focus-within { box-shadow:-2px 0 var(--border); padding-inline-start:.5rem; margin-inline-start:-.5rem; }
</style>
