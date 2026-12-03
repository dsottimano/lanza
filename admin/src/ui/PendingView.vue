<script setup lang="ts">
// "What needs me today" — everything the working branch holds that the live site
// doesn't, in one screen. One `compare` request builds the whole list (see
// backend/pending-changes.ts); opening a row is what loads that entry's detail.
//
import { computed, onMounted, ref } from "vue";
import { GitHubClient, GitHubError, PublishReviewError, type PublishReview } from "../backend/github";
import {
  loadPendingChanges,
  movedPublicUrl,
  type PendingChange,
  type ChangeTarget,
} from "../backend/pending-changes";
import { COLLECTIONS, getCollection, entryFolder, fileEntryPath, type FileEntry } from "../schema";
import { SCHEMA_PATH } from "../backend/schema";
import { site } from "../backend/site";
import { entryRoute } from "../router";
import { versionState, securityUpdateRequired } from "../backend/version";
import { reportError, clearError } from "../errors";

const props = defineProps<{ client: GitHubClient }>();
const emit = defineEmits<{ (e: "back"): void }>();

const review = ref<PublishReview | null>(null);
const changes = ref<PendingChange[]>([]);
const loading = ref(true);
const failed = ref(false);

const problem = ref<string | null>(null);
const syncing = ref(false);
const diverged = computed(() => review.value?.diff.status === "diverged");
const publishing = ref(false);
const doneMsg = ref<string | null>(null);

const blocked = computed(() =>
  versionState.value ? securityUpdateRequired(versionState.value) : false,
);

async function publish() {
  if (discarding.value || publishing.value || syncing.value || loading.value || !review.value || !changes.value.length || blocked.value || diverged.value) return;
  publishing.value = true;
  doneMsg.value = null;
  problem.value = null;
  clearError();
  try {
    const { merged } = await props.client.publish(
      "lanza: publish staging → production", review.value,
    );
    doneMsg.value = merged
      ? "Published — the site is rebuilding."
      : "Nothing to publish — production is already up to date.";
    await load();
  } catch (e) {
    if (e instanceof GitHubError && e.status === 409) {
      problem.value = "Your drafts are safe. The live site and drafts contain conflicting edits. Ask your agent to reconcile both versions on staging, preserving your changes, then check again. Nothing was overwritten.";
    } else if (e instanceof PublishReviewError) {
      problem.value = e.message;
      await load();
    } else {
      reportError(e, "Publish failed.");
    }
  } finally {
    publishing.value = false;
  }
}

async function updateDrafts() {
  if (discarding.value || !review.value || syncing.value || publishing.value || loading.value) return;
  syncing.value = true;
  problem.value = null;
  try {
    await props.client.updateDrafts(review.value);
    doneMsg.value = "Drafts updated. Review the combined changes below before publishing.";
    await load();
  } catch (e) {
    if (e instanceof GitHubError && e.status === 409) {
      problem.value = "Your drafts are safe. Both versions changed the same content, so they need to be reconciled by your agent. Ask it to merge main into staging while preserving your edits, then check again. Nothing was overwritten.";
    } else if (e instanceof PublishReviewError) {
      problem.value = e.message;
      await load();
    } else reportError(e, "Couldn't update drafts.");
  } finally { syncing.value = false; }
}

async function load() {
  loading.value = true;
  changes.value = [];
  failed.value = false;
  review.value = null;
  try {
    const snapshot = await props.client.publishReview();
    changes.value = await loadPendingChanges(props.client, undefined, snapshot);
    review.value = snapshot;
  } catch (e) {
    failed.value = true;
    reportError(e, "Couldn't load what's waiting to publish.");
  } finally {
    loading.value = false;
  }
}
onMounted(load);

// Ordered by BLAST RADIUS, widest first, because that is the order in which a
// reviewer should spend attention: a settings change (the content model, the menu,
// redirects) reshapes the whole site, a template changes every page using it, and
// an entry changes one page. Media last — an upload is the one thing here that
// only appears where a page already points at it.
const GROUPS: { kind: ChangeTarget["kind"]; label: string; blurb: string }[] = [
  { kind: "settings", label: "Settings", blurb: "Site-wide — affects every page." },
  { kind: "template", label: "Templates", blurb: "Affects every page using the template." },
  { kind: "entry", label: "Content", blurb: "One page each." },
  { kind: "media", label: "Media", blurb: "Uploads and static files." },
  { kind: "other", label: "Other files", blurb: "Not something the CMS edits." },
];

/** Sort key: collection, then SLUG, then locale — so a page and its translations
 *  sit next to each other instead of being split across locale folders. */
function sortKey(c: PendingChange): string {
  return c.target.kind === "entry"
    ? `${c.target.collection}/${c.target.slug}/${c.target.locale ?? ""}`
    : c.path;
}

const groups = computed(() =>
  GROUPS.map((g) => ({
    ...g,
    rows: changes.value
      .filter((c) => c.target.kind === g.kind)
      .sort((a, b) => sortKey(a).localeCompare(sortKey(b))),
  })).filter((g) => g.rows.length > 0),
);

const nothingWaiting = computed(() => !loading.value && !failed.value && !changes.value.length);

// ── rows → the screen that owns them ────────────────────────────────────────

const settingsFiles = (): FileEntry[] => {
  const fc = COLLECTIONS.find((c) => c.kind === "files");
  return fc && fc.kind === "files" ? fc.files : [];
};

// Which declared settings file a repo path is, localized variants included
// (data/menu.json → data/menu.es.json). fileEntryPath owns that splicing rule, so
// this asks it rather than restating it.
function settingsFileFor(path: string): FileEntry | null {
  for (const f of settingsFiles()) {
    if (f.file === path) return f;
    if (f.localized && site.locales.some((l) => fileEntryPath(f, l.code) === path)) return f;
  }
  return null;
}

// Settings files whose own editor was folded into a merged pane — the same
// mapping ui/Sidebar.vue makes in its Design and Structure groups. Without this,
// `/settings/menu` resolves to a pane nothing renders.
const FOLDED_PANEL: Record<string, string> = {
  menu: "header-footer",
  appearance: "brand-themes",
};

function routeFor(change: PendingChange): string | null {
  const t = change.target;

  if (t.kind === "entry") {
    const c = getCollection(t.collection);
    if (!c || c.kind !== "folder") return null;
    const locale = t.locale ?? site.defaultLocale;
    // Only link when the URL round-trips to THIS file. App.vue derives the entry
    // it opens as entryFolder(collection, locale)/<slug>.md, so a path that
    // doesn't reconstruct — the home page living at a localized collection's root
    // is the real case — would open a different entry, or a blank new one.
    return `${entryFolder(c, locale)}/${t.slug}.md` === change.path
      ? entryRoute(c.name, locale, t.slug)
      : null;
  }

  if (t.kind === "settings") {
    if (t.file === SCHEMA_PATH) return "/settings/contentTypes";
    const f = settingsFileFor(t.file);
    if (!f) return null; // e.g. data/site.json — no one screen owns all of it
    return `/settings/${FOLDED_PANEL[f.name] ?? f.name}`;
  }

  // Templates are edited inside the page that uses them, and media has no screen
  // of its own — the row still shows what changed, it just isn't a link.
  return null;
}

/** What to call a row. Entries read as a title, everything else as its path. */
function rowLabel(change: PendingChange): string {
  const t = change.target;
  if (t.kind === "entry") return t.slug;
  if (t.kind === "template") return t.template;
  return change.path;
}

function rowDetail(change: PendingChange): string {
  const t = change.target;
  if (t.kind !== "entry") return change.path;
  const c = getCollection(t.collection);
  const name = c?.label ?? t.collection;
  return t.locale ? `${name} · ${t.locale}` : name;
}

const STATUS_WORD: Record<PendingChange["status"], string> = {
  added: "new",
  modified: "edited",
  removed: "deleted",
  renamed: "renamed",
};

const redirectsPanel = computed(() => {
  const f = settingsFiles().find((x) => x.name === "redirects");
  return f ? `/settings/${f.name}` : null;
});

// ── Discard everything ──────────────────────────────────────────────────────
// Publish's opposite, and it belongs beside it: both move the whole draft at
// once, and an owner who can ship an agent's session must be able to throw it
// away without a terminal. The write itself is GitHubClient.discardDraft() —
// read its doc comment before changing anything here.
const discarding = ref(false);

/** The confirm names what will be removed from the current draft. The rows are
 *  already on screen, so the dialog lists them back. Capped
 *  because a browser confirm doesn't scroll. */
function discardSummary(): string {
  const rows = changes.value.map((c) => `  • ${rowLabel(c)} — ${STATUS_WORD[c.status]}`);
  const shown = rows.slice(0, 12);
  const more = rows.length - shown.length;
  const n = changes.value.length;
  return (
    `Throw away ${n} unpublished change${n === 1 ? "" : "s"}?\n\n` +
    shown.join("\n") +
    (more > 0 ? `\n  …and ${more} more` : "") +
    `\n\nThe reviewed published version will be restored in a new commit. Earlier drafts remain in Git history.`
  );
}

async function discardAll(): Promise<void> {
  if (!changes.value.length || discarding.value || publishing.value || syncing.value || loading.value || failed.value || !review.value) return;
  if (!window.confirm(discardSummary())) return;
  discarding.value = true;
  try {
    await props.client.discardDraft(review.value);
    // Reload rather than clearing the list locally: the screen then lands on its
    // own "Nothing waiting" state, from the server, so what it shows is true.
    await load();
  } catch (e) {
    reportError(e, "Couldn't discard the draft.");
  } finally {
    discarding.value = false;
  }
}
</script>

<template>
  <div class="min-h-screen">
    <header class="toolbar flex items-center justify-between gap-4 px-5 py-2.5">
      <button class="text-sm text-zinc-600 transition hover:text-zinc-900" @click="emit('back')">
        ← Back
      </button>
      <!-- The two ends of one decision: ship the whole draft or throw the whole
           draft away. The only publish control on this screen says what it does —
           there is no per-row publish, so offering one would be a lie. -->
      <div class="flex items-center gap-2">
        <button class="btn btn-ghost" :disabled="discarding || publishing || syncing || loading" @click="load">Refresh review</button>
        <button v-if="changes.length" class="btn btn-ghost" :disabled="discarding || publishing || syncing || loading || failed || !review" @click="discardAll">
          {{ discarding ? "Discarding…" : "Discard everything" }}
        </button>
        <button v-if="changes.length" class="btn btn-primary" :disabled="discarding || publishing || syncing || loading || failed || blocked || diverged || !review" @click="publish">
          {{ publishing ? "Publishing…" : "Publish everything" }}
        </button>
      </div>
    </header>

    <main class="mx-auto max-w-3xl px-6 pt-8 pb-24">
      <h1 class="mb-1 font-serif text-3xl font-bold tracking-tight text-zinc-900">
        Review &amp; publish
      </h1>
      <p class="mb-6 text-sm text-zinc-600">
        Everything saved to your drafts that the live site doesn't have yet. Publishing sends
        <strong>all of it</strong> at once.
      </p>

      <div v-if="blocked" class="mb-4 border-l-2 border-red-600 bg-red-50 px-4 py-3">
        <p class="text-sm leading-relaxed text-red-900">
          <strong class="font-semibold">Publishing is paused until this site is updated.</strong>
          It runs a version of the Lanza software that has been marked unsafe, and a
          build on that version is refused - so publishing now would leave the live site
          on its old content with no explanation. Go to <em>Software</em> and install the
          update, then publish.
        </p>
      </div>

      <p v-if="doneMsg" class="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
        {{ doneMsg }}
      </p>

      <div v-if="problem" role="alert" class="mb-4 border-l-2 border-amber-600 bg-amber-50 p-4">
        <h2 class="font-semibold">Publishing paused</h2>
        <p class="mt-2 text-sm">{{ problem }}</p>
        <button class="btn btn-ghost mt-3" :disabled="discarding || loading || publishing || syncing" @click="load">Check again</button>
      </div>
      <div v-if="diverged" class="mb-4 border-l-2 border-amber-600 bg-amber-50 p-4">
        <h2 class="font-semibold">The live site has newer changes</h2>
        <p class="mt-2 text-sm">Bring those changes into your drafts first. Your edits will be preserved. If the same content changed in both versions, we'll stop so it can be reconciled.</p>
        <button class="btn btn-secondary mt-3" :disabled="discarding || syncing || loading || publishing" @click="updateDrafts">{{ syncing ? 'Updating drafts…' : 'Update drafts' }}</button>
      </div>
      <div v-if="loading" class="card divide-y divide-[var(--border)] overflow-hidden">
        <div v-for="n in 4" :key="n" class="px-4 py-3.5">
          <span class="skeleton h-3.5 w-48 block" />
        </div>
      </div>

      <div
        v-else-if="failed"
        class="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--paper-card)] py-12 text-center"
      >
        <p class="text-sm text-zinc-600">Couldn't check what's waiting.</p>
        <button
          class="mt-3 text-sm font-medium text-zinc-900 underline-offset-2 hover:underline"
          @click="load"
        >
          Try again
        </button>
      </div>

      <!-- The healthy state. Nothing pending is good news and reads like it —
           not an empty table, and emphatically not an error. -->
      <div
        v-else-if="nothingWaiting"
        class="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--paper-card)] py-16 text-center"
      >
        <p class="text-sm font-medium text-zinc-900">Nothing waiting.</p>
        <p class="mt-1 text-sm text-zinc-600">Your site matches what's published.</p>
      </div>

      <div v-else class="flex flex-col gap-6">
        <section v-for="g in groups" :key="g.kind">
          <div class="mb-2 flex items-baseline justify-between">
            <h2 class="text-[0.68rem] font-semibold uppercase tracking-wider text-zinc-500">
              {{ g.label }}
            </h2>
            <span class="text-xs text-zinc-400">{{ g.blurb }}</span>
          </div>

          <ul class="card divide-y divide-[var(--border)] overflow-hidden">
            <li
              v-for="row in g.rows"
              :key="row.path"
              class="group flex items-center transition hover:bg-[var(--surface)]"
            >
              <component
                :is="routeFor(row) ? 'router-link' : 'div'"
                :to="routeFor(row) ?? undefined"
                class="min-w-0 flex-1 px-4 py-3 text-left"
              >
                <span class="flex items-baseline gap-2">
                  <span class="truncate text-sm text-zinc-800">{{ rowLabel(row) }}</span>
                  <span class="shrink-0 text-xs uppercase tracking-wide text-zinc-400">
                    {{ STATUS_WORD[row.status] }}
                  </span>
                </span>
                <span class="mt-0.5 block truncate text-xs text-zinc-500">{{ rowDetail(row) }}</span>

                <!-- The one case where publishing BREAKS something that already
                     works: the address moved, so every existing link to it 404s
                     unless a redirect goes out with it. -->
                <span v-if="movedPublicUrl(row)" class="mt-1 flex flex-wrap items-center gap-1.5">
                  <span class="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                    Address changed
                  </span>
                  <span class="text-xs text-zinc-500">was {{ row.previous?.path }}</span>
                </span>
              </component>

              <router-link
                v-if="movedPublicUrl(row) && redirectsPanel"
                :to="redirectsPanel"
                class="shrink-0 px-3 py-3 text-xs text-zinc-500 opacity-0 transition focus:opacity-100 hover:text-zinc-900 hover:underline group-hover:opacity-100"
              >
                Add redirect
              </router-link>
            </li>
          </ul>
        </section>
      </div>
    </main>
  </div>
</template>
