import { blend, generate, mix, models } from "./client";
import type { GenerateData, Model } from "./client";
import { client } from "./client/client.gen";
import { createModelQueue } from "./modelQueue";

const apiLocation = import.meta.env.VITE_STYLEGAN_API || "https://stylegan.mermaid.blue/api";

client.setConfig({ baseUrl: apiLocation });

const getModels = (() => {
  let cached: Model[] | null = null;
  async function get() {
    if (cached) {
      return cached;
    }
    const { data, error } = await models();
    if (data) {
      cached = data;
      return cached;
    }
    return Promise.reject(error);
  }
  return get;
})();

async function getModelsDict() {
  const list = await getModels();
  return list.reduce((a: Record<string, Model>, x: Model) => {
    a[x.id] = x;
    return a;
  }, {});
}

const runModel = createModelQueue();
const modelTimeoutMs = 60_000;

function runModelGenerate(model_id: string, query?: GenerateData["query"], timeoutMs = modelTimeoutMs, serial = true, session?: AbortSignal) {
  return runModel((signal) => generate({ path: { model_id }, query, signal }), timeoutMs, serial, session);
}

function runModelBlend(model_id: string, styles: string[], timeoutMs = modelTimeoutMs, serial = true, session?: AbortSignal) {
  return runModel((signal) => blend({ path: { model_id }, body: { styles }, signal }), timeoutMs, serial, session);
}

function runModelMix(model_id: string, styles: string[], timeoutMs = modelTimeoutMs, serial = true, session?: AbortSignal) {
  return runModel((signal) => mix({ path: { model_id }, body: { styles }, signal }), timeoutMs, serial, session);
}

export { apiLocation, client, getModels, getModelsDict, runModelGenerate, runModelBlend, runModelMix };
