import { computed, onScopeDispose, ref, shallowRef } from "vue";
import { dataurl } from "./utils";
import { hasBlendStyle, hasMixStyles, isWorkspaceImage } from "./workspace";

type RequestImage = (signal: AbortSignal) => Promise<{ data?: unknown; response?: Response }>;
export type ReadyCell = { id: string; status: "ready"; image: SimpleImage; selected: boolean; favorite: boolean };
type Cell = ReadyCell | { id: string; status: "pending" } | { id: string; status: "failed"; message: string; request: RequestImage };

export function useGenerationGrid(initial: WorkspaceGroup | undefined, operation: "Generation" | "Blend" | "Mix") {
  const session = new AbortController();
  const favorites = new Set(initial?.favorites);
  const favoritesOnly = ref(false);
  const cells = ref<Cell[]>(
    Object.entries(initial?.images ?? {}).map(([id, image]) => ({ id, image, status: "ready", selected: false, favorite: favorites.has(id) })),
  );
  const ready = computed(() => cells.value.filter((cell) => cell.status === "ready"));
  const selected = computed(() => ready.value.filter((cell) => cell.selected));
  const savedEntries = () => ready.value.map(({ id, favorite }) => ({ id, favorite }));
  const saved = shallowRef(savedEntries());
  const dirty = computed(
    () => ready.value.length !== saved.value.length || ready.value.some((c, i) => c.id !== saved.value[i].id || c.favorite !== saved.value[i].favorite),
  );
  const pending = computed(() => cells.value.some((cell) => cell.status === "pending"));

  async function fill(id: string, request: RequestImage) {
    let result: Cell;
    try {
      const { data, response } = await request(session.signal);
      if (!response) throw new Error("Could not reach the API.");
      if (!response.ok) throw new Error(`${operation} failed (HTTP ${response.status}).`);
      if (!isWorkspaceImage(data)) throw new Error("The API returned an invalid image.");
      if (operation === "Blend" && !hasBlendStyle(data)) throw new Error("The blend result has no usable style.");
      if (operation === "Mix" && !hasMixStyles(data)) throw new Error("The mix result has no usable styles.");
      // A 200 response is only useful if the browser can display its payload.
      const preview = new Image();
      preview.src = dataurl(data.data, data.mimeType);
      await preview.decode();
      result = { id, status: "ready", image: data, selected: false, favorite: false };
    } catch (error) {
      const timeout = error instanceof DOMException && error.name === "TimeoutError";
      result = {
        id,
        status: "failed",
        request,
        message: timeout ? `${operation} timed out.` : error instanceof Error ? error.message : `${operation} failed.`,
      };
    }
    if (session.signal.aborted) return;
    const index = cells.value.findIndex((cell) => cell.id === id);
    if (index !== -1) cells.value[index] = result;
  }

  function submit(request: RequestImage) {
    favoritesOnly.value = false;
    const id = crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join("-");
    cells.value.push({ id, status: "pending" });
    void fill(id, request);
  }

  function retry(id: string) {
    const index = cells.value.findIndex((cell) => cell.id === id);
    const cell = cells.value[index];
    if (cell?.status !== "failed") return;
    cells.value[index] = { id, status: "pending" };
    void fill(id, cell.request);
  }

  function deleteSelected() {
    cells.value = cells.value.filter((cell) => cell.status !== "ready" || !cell.selected);
  }

  function snapshot(): WorkspaceGroup {
    const images = Object.fromEntries(ready.value.map(({ id, image }) => [id, image]));
    const favorites = ready.value.filter((cell) => cell.favorite).map((cell) => cell.id);
    return { ...initial, images, ...(initial?.favorites || favorites.length ? { favorites } : {}) };
  }

  function markSaved() {
    saved.value = savedEntries();
  }

  const cancel = () => session.abort();
  onScopeDispose(cancel);
  return { cells, ready, selected, favoritesOnly, dirty, pending, submit, retry, deleteSelected, snapshot, markSaved, cancel };
}

export type ResultGallery = ReturnType<typeof useGenerationGrid>;
