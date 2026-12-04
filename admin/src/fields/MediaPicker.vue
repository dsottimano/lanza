<script setup lang="ts">
import { ref } from "vue";
import type { GitHubClient } from "../backend/github";
import MediaGallery from "../ui/MediaGallery.vue";

defineProps<{ client?: GitHubClient }>();
const emit = defineEmits<{ select: [url: string] }>();
const dialog = ref<HTMLDialogElement>();
const open = ref(false);
function choose(url: string) {
  dialog.value?.close();
  emit("select", url);
}
</script>
<template>
  <button v-if="client" type="button" class="btn btn-ghost" @click.stop="open = true; dialog?.showModal()">Choose from media</button>
  <Teleport v-if="client" to="body">
    <dialog ref="dialog" aria-label="Choose from media" class="m-auto max-h-[85vh] w-[min(52rem,94vw)] overflow-auto rounded-lg bg-white backdrop:bg-black/40" @close="open = false">
      <button type="button" class="btn btn-ghost float-right m-3" @click="dialog?.close()">Close</button>
      <MediaGallery v-if="open && client" :client="client" picker @select="choose" />
    </dialog>
  </Teleport>
</template>
