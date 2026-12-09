function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonBlank(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isDimension(value: unknown): boolean {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function isBase64Data(value: unknown): boolean {
  if (typeof value !== "string") return false;
  // Match the browser's forgiving base64 syntax without decoding every archived image.
  const data = value.replace(/[\t\n\f\r ]/g, "");
  const remainder = data.length % 4;
  return remainder !== 1 && (remainder === 0 || !data.endsWith("=")) && /^[a-zA-Z0-9+/]+={0,2}$/.test(data);
}

// Old data.gen entries were typed as ImageData, without a required latent.
// Validate the stored fields, but keep the entire image (including API metadata).
export function isWorkspaceImage(value: unknown): value is SimpleImage {
  return (
    isRecord(value) &&
    isBase64Data(value.data) &&
    typeof value.mimeType === "string" &&
    /^image\/[a-z0-9][a-z0-9!#$&^_.+-]*$/i.test(value.mimeType) &&
    isDimension(value.width) &&
    isDimension(value.height) &&
    (!Object.hasOwn(value, "latent") || typeof value.latent === "string")
  );
}

/** Older generated images can still be displayed and favorited without a usable style. */
export function hasBlendStyle(image: SimpleImage): image is SimpleImage & { style: string } {
  return Object.hasOwn(image, "style") && isBase64Data(image.style);
}

/** Mix results keep an ordered list of styles, including repeats. They are not Blend materials. */
export function hasMixStyles(image: SimpleImage): image is SimpleImage & { styles: string[] } {
  return Array.isArray(image.styles) && image.styles.length > 0 && image.styles.every(isBase64Data);
}

/** Blend and Mix both post ReconstructionRequestBody.styles. */
export const minReconstructionStyles = 1;
export const maxReconstructionStyles = 20;

/** The model list publishes maxStyles. A request still cannot exceed the reconstruction body limit. */
export function mixStyleLimit(maxStyles: number | undefined): number | undefined {
  if (typeof maxStyles !== "number" || !Number.isSafeInteger(maxStyles) || maxStyles < minReconstructionStyles) return undefined;
  return Math.min(maxStyles, maxReconstructionStyles);
}

type ModelSample = { label: string | null; latent: string; style: string; data: string };

/** Turn models[].samples into the Generate gallery that a new workspace starts with. */
export function sampleImages(model: { id: string; mimeType: string; width: number; height: number; samples: ModelSample[] }): Record<string, SimpleImage> {
  const images: Record<string, SimpleImage> = {};
  model.samples.forEach((sample, index) => {
    const image = {
      model: model.id,
      mimeType: model.mimeType,
      width: model.width,
      height: model.height,
      data: sample.data,
      latent: sample.latent,
      style: sample.style,
      label: sample.label,
    };
    if (isWorkspaceImage(image)) images[`sample-${index}`] = image;
  });
  return images;
}

function isFavorites(value: unknown, images: Record<string, unknown>): value is string[] {
  return Array.isArray(value) && value.every((id) => typeof id === "string" && Object.hasOwn(images, id)) && new Set(value).size === value.length;
}

function isGroup(value: unknown): value is WorkspaceGroup {
  return (
    isRecord(value) &&
    (!Object.hasOwn(value, "groupName") || typeof value.groupName === "string") &&
    isRecord(value.images) &&
    Object.values(value.images).every(isWorkspaceImage) &&
    (!Object.hasOwn(value, "favorites") || isFavorites(value.favorites, value.images))
  );
}

function isGroups(value: unknown): value is WorkspaceState["data"]["generated"] {
  return isRecord(value) && Object.hasOwn(value, "default") && Object.values(value).every(isGroup);
}

function migrateImage(value: unknown, index: number): [string, SimpleImage] {
  // The snake_case data.gen schema predates the rename to modelId/mimeType.
  const image = isRecord(value) && !Object.hasOwn(value, "mimeType") ? { ...value, mimeType: value.mime_type } : value;
  if (!isWorkspaceImage(image)) {
    throw new Error(`Invalid image at data.gen[${index}].`);
  }
  // Arrays had no image keys. Stable, non-numeric keys keep their insertion order.
  return [`legacy-${index}`, image];
}

function assertBlended(value: unknown): asserts value is WorkspaceGroup {
  if (!isGroup(value) || !Object.values(value.images).every(hasBlendStyle)) {
    throw new Error("Invalid data.blended: expected a group with valid favorites and a single base64 style on every image.");
  }
}

function assertMixed(value: unknown): asserts value is WorkspaceGroup {
  if (!isGroup(value) || !Object.values(value.images).every(hasMixStyles)) {
    throw new Error("Invalid data.mixed: expected a group with valid favorites and a nonempty ordered styles array on every image.");
  }
}

/** Read the whole file before exposing any of it to the active session. */
export function parseWorkspace(text: string): WorkspaceState {
  let value: unknown;
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("The file is not valid JSON.");
  }
  if (!isRecord(value) || !isRecord(value.data)) {
    throw new Error("Expected a workspace with a model ID and workspace data.");
  }
  const data = value.data;
  if (Object.hasOwn(data, "blended")) assertBlended(data.blended);
  if (Object.hasOwn(data, "mixed")) assertMixed(data.mixed);
  if (Object.hasOwn(data, "generated")) {
    if (Object.hasOwn(data, "gen") || !isNonBlank(value.modelId) || !isGroups(data.generated)) {
      throw new Error("Invalid workspace: check the model ID, default group, images, and favorites in every group.");
    }
    return { ...value, modelId: value.modelId, data: { ...data, generated: data.generated } };
  }
  const { gen, ...otherData } = data;
  if (!Array.isArray(gen)) {
    throw new Error("Unsupported workspace format: expected data.generated or a legacy data.gen array.");
  }
  const modelId = Object.hasOwn(value, "modelId") ? value.modelId : value.model_id;
  if (!isNonBlank(modelId)) {
    throw new Error("Invalid workspace: the model ID must be a non-empty string.");
  }
  const images = Object.fromEntries(gen.map(migrateImage));
  return { ...value, modelId, data: { ...otherData, generated: { default: { images } } } };
}
