<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import type { Model } from "../client";
import { getModels } from "../call";
import { dataurl } from "../utils";
import { parseWorkspace } from "../workspace";
import ItemCard from "../components/ThumbnailCard.vue";
import LoadingIndicator from "../components/LoadingIndicator.vue";

const props = defineProps<{
  selector: (model: Model) => void;
  updater: (state: WorkspaceState) => void;
}>();

const models = ref<Model[] | null>();
const importError = ref("");
let readId = 0;
let active = true;

async function upload(event: Event): Promise<void> {
  const fileInput = event.currentTarget;
  if (!(fileInput instanceof HTMLInputElement)) return;
  const file = fileInput.files?.[0];
  if (!file) return;
  const id = ++readId;
  fileInput.value = ""; // Permit retrying the same file.
  importError.value = "";

  let text: string;
  try {
    text = await file.text();
  } catch {
    if (id === readId) importError.value = "Could not read the selected file.";
    return;
  }
  if (id !== readId) return;
  let state: WorkspaceState;
  try {
    state = parseWorkspace(text);
  } catch (error) {
    importError.value = error instanceof Error ? error.message : "Could not load the workspace.";
    return;
  }
  props.updater(state);
}

const loadingMinDelayMs = 800;
const timeoutMs = 5000;
let modelTimer: number;

onMounted(() => {
  modelTimer = window.setTimeout(async () => {
    modelTimer = window.setTimeout(() => (models.value = null), timeoutMs);
    try {
      const list = await getModels();
      if (active && models.value === undefined) models.value = list;
    } catch {
      if (active) models.value = null;
    } finally {
      window.clearTimeout(modelTimer);
    }
  }, loadingMinDelayMs);
});

onBeforeUnmount(() => {
  active = false;
  ++readId;
  window.clearTimeout(modelTimer);
});
</script>

<template>
  <main>
    <h2>New Workspace</h2>
    <LoadingIndicator v-if="models === undefined"></LoadingIndicator>
    <div v-else-if="models === null">Sorry, we couldn't load the models. Please try again later.</div>
    <div v-else>
      <ul class="model-list">
        <li v-for="val in models" :key="val.id">
          <ItemCard class="model-list-card" :thumbnail="dataurl(val.samples[0]?.data ?? '', val.mimeType)" @click="() => props.selector(val)">
            <h3 class="name">{{ val.name }}</h3>
            <div class="description">{{ val.description }} ({{ val.width }}x{{ val.height }})</div>
          </ItemCard>
        </li>
      </ul>
    </div>
    <h2><label for="workspace-file">Load Workspace</label></h2>
    <input id="workspace-file" type="file" accept=".json,application/json" @change="upload" />
    <p v-if="importError" role="alert">{{ importError }}</p>
  </main>
</template>

<style scoped>
.model-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  align-items: stretch;
  gap: 20px;
}

.model-list li {
  display: block;
}

.model-list-card {
  height: 100%;
  cursor: pointer;
}

@media (any-hover: hover) {
  .model-list-card:hover {
    background-color: #fff6;
  }
}
</style>
