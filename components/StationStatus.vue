<template>
  <p v-if="check" class="flex items-start mt-1 text-sm" :class="text">
    <span class="w-2.5 h-2.5 mt-1.5 mr-2 rounded-full shrink-0" :class="dot" aria-hidden="true"></span>
    {{ check.detail }}
  </p>
</template>

<script setup>
const props = defineProps(["check"]);
const dot = computed(() => ({ ok: "bg-green-500", alexa: "bg-amber-400", dead: "bg-red-500" }[props.check?.state] || "bg-stone-500"));
const text = computed(() => ({ alexa: "text-amber-300", dead: "text-red-400" }[props.check?.state] || "text-stone-400"));
</script>
