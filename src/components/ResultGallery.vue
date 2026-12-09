<script setup lang="ts">
import { computed } from "vue";
import type { ReadyCell, ResultGallery } from "../useGenerationGrid";
import { dataurl } from "../utils";
import ComputingIndicator from "./ComputingIndicator.vue";
import HorizontalSplitter from "./HorizontalSplitter.vue";
import ImageGrid from "./ImageGrid.vue";
import SelectionItem from "./SelectionItem.vue";

export type GallerySend = { id: string; label: string; enabled: boolean; hint: string };

const props = defineProps<{ gallery: ResultGallery; imageLabel: string; sends?: GallerySend[] }>();
const emit = defineEmits<{ send: [id: string]; deleteSelected: [] }>();
const { favoritesOnly } = props.gallery;
const visible = computed(() => props.gallery.cells.value.filter((cell) => !favoritesOnly.value || (cell.status === "ready" && cell.favorite)));
const sends = computed(() => props.sends ?? []);
const statusHint = computed(() => sends.value.find((target) => target.hint)?.hint ?? "");

function filter(onlyFavorites: boolean) {
  favoritesOnly.value = onlyFavorites;
  if (onlyFavorites) {
    for (const cell of props.gallery.selected.value) if (!cell.favorite) cell.selected = false;
  }
}
function toggleFavorite(cell: ReadyCell) {
  cell.favorite = !cell.favorite;
  if (favoritesOnly.value && !cell.favorite) cell.selected = false;
}
</script>

<template>
  <div class="gallery-controls">
    <button :aria-pressed="!favoritesOnly" @click="filter(false)">All</button>
    <button :aria-pressed="favoritesOnly" @click="filter(true)">Favorites</button>
    <slot name="action" />
  </div>
  <HorizontalSplitter>
    <template #left>
      <ImageGrid>
        <div v-for="(cell, index) in visible" :key="cell.id">
          <template v-if="cell.status === 'ready'">
            <SelectionItem v-model="cell.selected">
              <img :src="dataurl(cell.image.data, cell.image.mimeType)" :alt="`${imageLabel} ${index + 1}`" />
            </SelectionItem>
            <div class="image-actions">
              <button :aria-label="cell.favorite ? 'Remove from favorites' : 'Add to favorites'" :aria-pressed="cell.favorite" @click="toggleFavorite(cell)">
                {{ cell.favorite ? "★" : "☆" }}
              </button>
              <button :aria-label="`Download ${imageLabel} ${index + 1}`" @click="downloadImage(cell, index)">⬇️</button>
            </div>
          </template>
          <ComputingIndicator v-else-if="cell.status === 'pending'" :scale="1.5" role="status" aria-label="Processing image" />
          <div v-else>
            <p role="status">{{ cell.message }}</p>
            <button @click="gallery.retry(cell.id)">Retry</button>
          </div>
        </div>
      </ImageGrid>
      <p v-if="favoritesOnly && !visible.length">No favorites yet.</p>
    </template>
    <template #right>
      <button v-for="target in sends" :key="target.id" :disabled="!target.enabled" @click="emit('send', target.id)">{{ target.label }}</button>
      <button :disabled="!gallery.selected.value.length" @click="emit('deleteSelected')">Delete</button>
      <p v-if="statusHint" role="status">{{ statusHint }}</p>
    </template>
  </HorizontalSplitter>
</template>

<style scoped>
.gallery-controls {
  display: flex;
  gap: 0.5rem;
  margin-block: 0.5rem;
}
.gallery-controls button[aria-pressed="true"] {
  font-weight: bold;
  text-decoration: underline;
}
.image-actions {
  display: flex;
  gap: 0.25rem;
}
</style>
