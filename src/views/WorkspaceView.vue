<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from "vue";
import type { Model } from "../client";
import { getModelsDict } from "../call";
import { dataurl, now } from "../utils";
import { maxReconstructionStyles } from "../workspace";
import { useBlendWorkspace } from "../useBlendWorkspace";
import ResultGallery from "../components/ResultGallery.vue";
import TabStack from "../components/TabStack.vue";

const props = defineProps<{ state: WorkspaceState }>();
const emit = defineEmits<{ close: [] }>();

const minPsi = 0.1;
const maxPsi = 2;
const psiStep = 0.1;

function quantizePsi(value: number) {
  const steps = Math.round(value / psiStep);
  return Math.min(maxPsi, Math.max(minPsi, Math.round(steps * psiStep * 10) / 10));
}

const modelMaxStyles = ref<number | undefined>(undefined);
const modelSpec = ref<Model>();
const psi = ref(1);
const generateLabel = ref("");
const {
  generated,
  blended,
  mixed,
  materials,
  mixMaterials,
  styleLimit,
  blendOffers,
  mixOffers,
  dirty,
  pending,
  generate,
  send,
  removeMaterial,
  duplicateBlendMaterial,
  removeMixMaterial,
  moveMixMaterial,
  moveMixMaterialTo,
  duplicateMixMaterial,
  deleteSelected,
  runBlend,
  runMix,
  snapshot,
  markSaved,
  cancel,
} = useBlendWorkspace(props.state, modelMaxStyles);

function gallerySends(source: "generated" | "blended") {
  const blend = blendOffers[source].value;
  const mix = mixOffers[source].value;
  return [
    { id: "blend", label: "Send to Blend", enabled: !!blend.additions.length, hint: blend.hint },
    { id: "mix", label: "Send to Mix", enabled: !!mix.additions.length, hint: mix.hint },
  ];
}

const tabTitles = computed(() => ({
  generate: "Generate",
  studio: `Blend Studio (${materials.value.length})`,
  results: `Blend Results (${blended.cells.value.length})`,
  mixStudio: `Mix Studio (${mixMaterials.value.length})`,
  mixResults: `Mix Results (${mixed.cells.value.length})`,
}));

const stamp = now();
const modelLabel = ref(props.state.modelId);
const customFilename = ref<string | null>(null);
const filename = computed({
  get: () => customFilename.value ?? `${modelLabel.value}-${stamp}`,
  set: (value: string) => (customFilename.value = value),
});
void getModelsDict()
  .then((models) => {
    const model = models[props.state.modelId];
    modelSpec.value = model;
    modelLabel.value = model?.name || props.state.modelId;
    if (typeof model?.maxStyles === "number") modelMaxStyles.value = model.maxStyles;
  })
  .catch(() => {
    /* An offline workspace can still be downloaded using its model ID. */
  });

const downloadError = ref("");
function download() {
  downloadError.value = "";
  try {
    const blob = new Blob([JSON.stringify(snapshot(), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    try {
      const link = document.createElement("a");
      link.href = url;
      link.download = `${filename.value.trim() || `${modelLabel.value}-${now()}`}.json`;
      link.click();
      markSaved();
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 0);
    }
  } catch {
    downloadError.value = "Could not download the workspace. Please try again.";
  }
}

const title = document.title;
watch(dirty, (value) => (document.title = value ? `*${title}` : title));
const hasWork = computed(() => dirty.value || pending.value);
function warnBeforeUnload(event: BeforeUnloadEvent) {
  event.preventDefault();
  event.returnValue = true;
}
watch(
  hasWork,
  (value) => {
    if (value) window.addEventListener("beforeunload", warnBeforeUnload);
    else window.removeEventListener("beforeunload", warnBeforeUnload);
  },
  { flush: "sync" },
);
onScopeDispose(() => {
  window.removeEventListener("beforeunload", warnBeforeUnload);
  document.title = title;
});

function reset() {
  if (hasWork.value && !window.confirm("Reset this workspace? Unsaved changes and pending generations will be discarded.")) return;
  cancel();
  emit("close");
}

function runGenerate() {
  const query: { psi: number; label?: string } = { psi: quantizePsi(psi.value) };
  if (modelSpec.value?.conditional && generateLabel.value) query.label = generateLabel.value;
  generate(query);
}

function onSend(source: "generated" | "blended", target: string) {
  if (target === "blend" || target === "mix") send(source, target);
}

const formatter = new Intl.NumberFormat("us-EN", {
  style: "percent",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

function firstBlendMaterial(source: string, id: string, index: number) {
  for (let i = 0; i < materials.value.length; i++) {
    const item = materials.value[i];
    if (item.source === source && item.id === id) {
      return i === index;
    }
  }
  return true;
}

function blendShare(source: string, id: string) {
  const count = materials.value.filter((item) => item.source === source && item.id === id).length;
  return formatter.format(count / materials.value.length);
}

let mixDragKey = "";

function onMixDragStart(key: string, event: DragEvent) {
  mixDragKey = key;
  if (!event.dataTransfer) return;
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("text/plain", key);
}

function onMixDragOver(event: DragEvent) {
  const item = event.currentTarget;
  if (!(item instanceof HTMLElement) || !mixDragKey || !item.parentElement) return;
  for (const child of item.parentElement.children) child.classList.remove("dropping");
  if (item.dataset.key !== mixDragKey) item.classList.add("dropping");
}

function onMixDrop(index: number) {
  if (mixDragKey) moveMixMaterialTo(mixDragKey, index);
  mixDragKey = "";
}

function onMixDragEnd(event: DragEvent) {
  const list = event.currentTarget instanceof HTMLElement ? event.currentTarget.closest("ul") : null;
  list?.querySelectorAll(".dropping").forEach((item) => item.classList.remove("dropping"));
  mixDragKey = "";
}
</script>

<template>
  <main>
    <h2>Workspace</h2>
    <button @click="reset">Reset</button>
    <button @click="download">DOWNLOAD</button>
    <input v-model="filename" type="text" aria-label="Download filename" />
    <p v-if="downloadError" role="alert">{{ downloadError }}</p>

    <TabStack :custom-titles="tabTitles">
      <template #generate>
        <ResultGallery
          :gallery="generated"
          image-label="Generated image"
          :npy="['latent', 'style']"
          :sends="gallerySends('generated')"
          @send="onSend('generated', $event)"
          @delete-selected="deleteSelected('generated')"
        >
          <template #action>
            <label class="generate-option">
              psi
              <input v-model.number="psi" type="range" :min="minPsi" :max="maxPsi" :step="psiStep" aria-label="psi" />
              <span>{{ quantizePsi(psi).toFixed(1) }}</span>
            </label>
            <label v-if="modelSpec?.conditional" class="generate-option">
              label
              <select v-model="generateLabel" aria-label="Generate label">
                <option value="">None</option>
                <option v-for="label in modelSpec.labels ?? []" :key="label" :value="label">{{ label }}</option>
              </select>
            </label>
            <button @click="runGenerate">GEN</button>
          </template>
        </ResultGallery>
      </template>
      <template #studio>
        <h3>Blend Studio</h3>
        <p v-if="!materials.length">Select images in Generate or Blend Results, then choose Send to Blend.</p>
        <p v-else>Run Blend averages these styles and adds an image to Blend Results. Duplicate a material to give it a larger share.</p>
        <p>Materials: {{ materials.length }} / {{ maxReconstructionStyles }}</p>
        <ul class="materials">
          <li v-for="(material, index) in materials" :key="material.key">
            <img :src="dataurl(material.image.data, material.image.mimeType)" :alt="`Blend material ${index + 1}`" />
            <span>{{ material.source === "generated" ? "Generate" : "Blend Results" }}</span>
            <span v-show="firstBlendMaterial(material.source, material.id, index)">Share {{ blendShare(material.source, material.id) }}</span>
            <div class="material-actions">
              <button
                :disabled="materials.length >= maxReconstructionStyles"
                :aria-label="`Duplicate material ${index + 1}`"
                @click="duplicateBlendMaterial(material.key)"
              >
                Duplicate
              </button>
              <button :aria-label="`Remove material ${index + 1}`" @click="removeMaterial(material.key)">Remove</button>
            </div>
          </li>
        </ul>
        <button :disabled="!materials.length" @click="runBlend">Run Blend</button>
      </template>
      <template #results>
        <ResultGallery
          :gallery="blended"
          image-label="Blended image"
          :npy="['style']"
          :sends="gallerySends('blended')"
          @send="onSend('blended', $event)"
          @delete-selected="deleteSelected('blended')"
        />
        <p v-if="!blended.cells.value.length">Completed blends will appear here after you run Blend in the studio.</p>
      </template>
      <template #mixStudio>
        <h3>Mix Studio</h3>
        <p v-if="!mixMaterials.length">Select images in Generate or Blend Results, then choose Send to Mix. Order and repeats matter.</p>
        <p v-else>
          Run Mix stitches these styles in order and adds a compound image to Mix Results. Drag a thumbnail to reorder. Materials stay here for the next mix.
        </p>
        <p v-if="styleLimit === undefined">Mix is unavailable until the model list provides a style limit.</p>
        <p v-else>Styles: {{ mixMaterials.length }} / {{ styleLimit }} (⇦ left for the big picture, right for texture details ⇨)</p>
        <ul class="materials">
          <li
            v-for="(material, index) in mixMaterials"
            :key="material.key"
            :data-key="material.key"
            @dragover.prevent="onMixDragOver"
            @drop.prevent="onMixDrop(index)"
          >
            <img
              class="reorder-handle"
              draggable="true"
              :src="dataurl(material.image.data, material.image.mimeType)"
              :alt="`Mix style ${index + 1}`"
              @dragstart="onMixDragStart(material.key, $event)"
              @dragend="onMixDragEnd"
            />
            <span>{{ material.source === "generated" ? "Generate" : "Blend Results" }}</span>
            <div class="material-actions">
              <button :disabled="index === 0" :aria-label="`Move style ${index + 1} up`" @click="moveMixMaterial(material.key, -1)">Up</button>
              <button :disabled="index === mixMaterials.length - 1" :aria-label="`Move style ${index + 1} down`" @click="moveMixMaterial(material.key, 1)">
                Down
              </button>
              <button
                :disabled="styleLimit === undefined || mixMaterials.length >= styleLimit"
                :aria-label="`Duplicate style ${index + 1}`"
                @click="duplicateMixMaterial(material.key)"
              >
                Duplicate
              </button>
              <button :aria-label="`Remove style ${index + 1}`" @click="removeMixMaterial(material.key)">Remove</button>
            </div>
          </li>
        </ul>
        <button :disabled="!mixMaterials.length || styleLimit === undefined || mixMaterials.length > styleLimit" @click="runMix">Run Mix</button>
      </template>
      <template #mixResults>
        <ResultGallery :gallery="mixed" image-label="Mixed image" @delete-selected="mixed.deleteSelected()" />
        <p v-if="!mixed.cells.value.length">Completed mixes will appear here after you run Mix in the studio.</p>
      </template>
    </TabStack>
  </main>
</template>

<style scoped>
.materials {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  list-style: none;
}
.materials li {
  display: grid;
  justify-items: start;
  gap: 0.25rem;
}
.materials img {
  width: 6rem;
  height: 6rem;
  object-fit: contain;
}
.reorder-handle {
  cursor: grab;
}
.materials li.dropping {
  outline: 2px solid #333;
  outline-offset: 2px;
}
.material-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
}
.generate-option {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}
.generate-option input[type="range"] {
  width: 8rem;
}
</style>
