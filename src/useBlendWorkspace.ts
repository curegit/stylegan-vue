import { computed, type Ref, shallowRef } from "vue";
import { runModelBlend, runModelGenerate, runModelMix } from "./call";
import type { GenerateData } from "./client";
import { useGenerationGrid } from "./useGenerationGrid";
import { hasBlendStyle, maxReconstructionStyles, minReconstructionStyles, mixStyleLimit } from "./workspace";

type Source = "generated" | "blended";
type BlendMaterial = { key: string; id: string; source: Source; image: SimpleImage & { style: string } };
type MixMaterial = { key: string; id: string; source: Source; image: SimpleImage & { style: string } };

function newKey() {
  return crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join("-");
}

export function useBlendWorkspace(initial: WorkspaceState, modelMaxStyles: Ref<number | undefined>) {
  const generated = useGenerationGrid(initial.data.generated.default, "Generation");
  const blended = useGenerationGrid(initial.data.blended, "Blend");
  const mixed = useGenerationGrid(initial.data.mixed, "Mix");
  const galleries = { generated, blended };
  const materials = shallowRef<BlendMaterial[]>([]);
  const mixMaterials = shallowRef<MixMaterial[]>([]);
  const styleLimit = computed(() => mixStyleLimit(modelMaxStyles.value));

  function offerBlend(source: Source) {
    const additions: BlendMaterial[] = [];
    for (const { id, image } of galleries[source].selected.value) {
      if (!hasBlendStyle(image)) return { additions: [], hint: "An image without a style cannot be sent to Blend." };
      if (!materials.value.some((m) => m.source === source && m.id === id)) additions.push({ key: newKey(), id, source, image });
    }
    if (materials.value.length + additions.length > maxReconstructionStyles) {
      return { additions: [], hint: `Blend accepts up to ${maxReconstructionStyles} materials. Remove some or select fewer images.` };
    }
    const hint = !additions.length && galleries[source].selected.value.length ? "Already in Blend Studio. Use Duplicate to give it more weight." : "";
    return { additions, hint };
  }

  function offerMix(source: Source) {
    const selected = galleries[source].selected.value;
    if (!selected.length) return { additions: [] as MixMaterial[], hint: "" };
    const limit = styleLimit.value;
    if (limit === undefined) {
      return { additions: [] as MixMaterial[], hint: "Mix needs the model's style limit from the model list." };
    }
    const additions: MixMaterial[] = [];
    for (const { id, image } of selected) {
      if (!hasBlendStyle(image)) return { additions: [], hint: "An image without a style cannot be sent to Mix." };
      if (!mixMaterials.value.some((m) => m.source === source && m.id === id)) additions.push({ key: newKey(), id, source, image });
    }
    if (mixMaterials.value.length + additions.length > limit) {
      return { additions: [], hint: `Mix accepts up to ${limit} styles for this model. Remove some or select fewer images.` };
    }
    const hint = !additions.length && selected.length ? "Already in Mix Studio. Use Duplicate to repeat a style." : "";
    return { additions, hint };
  }

  const blendOffers = { generated: computed(() => offerBlend("generated")), blended: computed(() => offerBlend("blended")) };
  const mixOffers = { generated: computed(() => offerMix("generated")), blended: computed(() => offerMix("blended")) };
  /** Keep the old name for Blend callers while Mix uses mixOffers. */
  const offers = blendOffers;

  function send(source: Source, target: "blend" | "mix" = "blend") {
    if (target === "mix") {
      const { additions } = mixOffers[source].value;
      if (additions.length) mixMaterials.value = [...mixMaterials.value, ...additions];
      return;
    }
    const { additions } = blendOffers[source].value;
    if (additions.length) materials.value = [...materials.value, ...additions];
  }

  function removeMaterial(key: string) {
    materials.value = materials.value.filter((m) => m.key !== key);
  }

  function duplicateBlendMaterial(key: string) {
    if (materials.value.length >= maxReconstructionStyles) return;
    const index = materials.value.findIndex((m) => m.key === key);
    if (index < 0) return;
    const copy = { ...materials.value[index], key: newKey() };
    materials.value = [...materials.value.slice(0, index + 1), copy, ...materials.value.slice(index + 1)];
  }

  function removeMixMaterial(key: string) {
    mixMaterials.value = mixMaterials.value.filter((m) => m.key !== key);
  }

  function moveMixMaterialTo(key: string, index: number) {
    const from = mixMaterials.value.findIndex((m) => m.key === key);
    if (from < 0 || index < 0 || index >= mixMaterials.value.length || from === index) return;
    const copy = mixMaterials.value.slice();
    const [item] = copy.splice(from, 1);
    // The original target index is still the right slot after removal: moving down lands after it, moving up lands on it.
    copy.splice(index, 0, item);
    mixMaterials.value = copy;
  }

  function moveMixMaterial(key: string, delta: -1 | 1) {
    const index = mixMaterials.value.findIndex((m) => m.key === key);
    if (index < 0) return;
    moveMixMaterialTo(key, index + delta);
  }

  function duplicateMixMaterial(key: string) {
    const limit = styleLimit.value;
    if (limit === undefined || mixMaterials.value.length >= limit) return;
    const index = mixMaterials.value.findIndex((m) => m.key === key);
    if (index < 0) return;
    const copy = { ...mixMaterials.value[index], key: newKey() };
    mixMaterials.value = [...mixMaterials.value.slice(0, index + 1), copy, ...mixMaterials.value.slice(index + 1)];
  }

  function deleteSelected(source: Source) {
    const gallery = galleries[source];
    const deleted = new Set(gallery.selected.value.map((cell) => cell.id));
    materials.value = materials.value.filter((m) => m.source !== source || !deleted.has(m.id));
    mixMaterials.value = mixMaterials.value.filter((m) => m.source !== source || !deleted.has(m.id));
    gallery.deleteSelected();
  }

  function generate(query?: GenerateData["query"]) {
    // Keep the slider values with this request. Retry must not pick up a later psi or label.
    const captured = query === undefined ? undefined : { ...query };
    generated.submit(async (signal) => {
      const result = await runModelGenerate(initial.modelId, captured, undefined, true, signal);
      if (!result.data || captured?.psi === undefined) return result;
      return { ...result, data: { ...result.data, psi: captured.psi } };
    });
  }

  function runBlend() {
    if (materials.value.length < minReconstructionStyles || materials.value.length > maxReconstructionStyles) return;
    // Capture strings, not gallery IDs: editing the studio or deleting a source must not change a queued request or its retry.
    const styles = materials.value.map((m) => m.image.style);
    blended.submit((signal) => runModelBlend(initial.modelId, styles, undefined, true, signal));
  }

  function runMix() {
    const limit = styleLimit.value;
    if (limit === undefined || mixMaterials.value.length < minReconstructionStyles || mixMaterials.value.length > limit) return;
    const styles = mixMaterials.value.map((m) => m.image.style);
    mixed.submit((signal) => runModelMix(initial.modelId, styles, undefined, true, signal));
  }

  function snapshot(): WorkspaceState {
    const data = { ...initial.data, generated: { ...initial.data.generated, default: generated.snapshot() } };
    if (initial.data.blended || blended.ready.value.length) data.blended = blended.snapshot();
    if (initial.data.mixed || mixed.ready.value.length) data.mixed = mixed.snapshot();
    return { ...initial, data };
  }

  return {
    generated,
    blended,
    mixed,
    materials,
    mixMaterials,
    styleLimit,
    offers,
    blendOffers,
    mixOffers,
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
    dirty: computed(() => generated.dirty.value || blended.dirty.value || mixed.dirty.value),
    pending: computed(() => generated.pending.value || blended.pending.value || mixed.pending.value),
    markSaved() {
      generated.markSaved();
      blended.markSaved();
      mixed.markSaved();
    },
    cancel() {
      generated.cancel();
      blended.cancel();
      mixed.cancel();
    },
  };
}
