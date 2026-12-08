<script setup lang="ts">
import { shallowRef } from "vue";

import HeaderPart from "./parts/HeaderPart.vue";
import HomeView from "./views/HomeView.vue";
import WorkspaceView from "./views/WorkspaceView.vue";
import FooterPart from "./parts/FooterPart.vue";

const state = shallowRef<WorkspaceState | null>(null);

function update(newState: WorkspaceState) {
  state.value = newState;
}

function selectModel(name: string) {
  state.value = {
    modelId: name,
    data: {
      generated: {
        default: {
          images: {},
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
