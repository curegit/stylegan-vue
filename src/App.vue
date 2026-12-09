<script setup lang="ts">
import { shallowRef } from "vue";
import type { Model } from "./client";
import { sampleImages } from "./workspace";

import HeaderPart from "./parts/HeaderPart.vue";
import HomeView from "./views/HomeView.vue";
import WorkspaceView from "./views/WorkspaceView.vue";
import FooterPart from "./parts/FooterPart.vue";

const state = shallowRef<WorkspaceState | null>(null);

function update(newState: WorkspaceState) {
  state.value = newState;
}

function selectModel(model: Model) {
  state.value = {
    modelId: model.id,
    data: {
      generated: {
        default: {
          images: sampleImages(model),
        },
      },
    },
  };
}

function reset() {
  state.value = null;
}
</script>

<template>
  <HeaderPart />
  <div id="view">
    <HomeView v-if="state === null" :selector="selectModel" :updater="update" />
    <Transition name="bounce">
      <WorkspaceView v-if="state !== null" :state="state" @close="reset" />
    </Transition>
  </div>
  <FooterPart />
</template>
