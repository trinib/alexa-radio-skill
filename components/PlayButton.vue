<template>
  <button type="button" @click.prevent="toggle(url)" :title="label" :aria-label="`${label} ${name}`"
    class="flex items-center justify-center w-10 h-10 rounded-full shrink-0 bg-purple-900 text-stone-200 hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-purple-400">
    <IconLoading v-if="state === 'loading'" class="w-5 h-5 animate-spin" />
    <IconStop v-else-if="state === 'playing'" class="w-5 h-5" />
    <IconAlertCircleOutline v-else-if="state === 'failed'" class="w-5 h-5" />
    <IconPlay v-else class="w-5 h-5" />
  </button>
</template>

<script setup>
import { IconPlay, IconStop, IconLoading, IconAlertCircleOutline } from "@iconify-prerendered/vue-mdi";

const props = defineProps(["url", "name"]);
const { playing, toggle } = usePlayer();
const state = computed(() => (playing.value.url === props.url ? playing.value.state : "stopped"));
const label = computed(() => ({ loading: "Stop", playing: "Stop", failed: "Your browser couldn't play this. Try again:" }[state.value] || "Listen to"));
</script>
