<template>
  <div class="max-w-xl px-3 py-8 mx-auto">
    <h1 class="text-2xl font-bold text-purple-100 font-arvo">Find stations</h1>
    <form class="flex mt-4 space-x-2" role="search" @submit.prevent="search">
      <input v-model="words" type="search" aria-label="Station, style or country" placeholder="soca, gospel, Trinidad..."
        class="flex-1 min-w-0 px-3 py-2 border rounded bg-stone-900 border-stone-600 text-stone-200 focus:outline-none focus:border-violet-400" />
      <button type="submit" :disabled="busy || !words.trim()"
        class="px-4 py-2 font-semibold rounded bg-purple-900 text-stone-200 hover:bg-purple-700 disabled:opacity-50">
        {{ busy ? "Searching..." : "Search" }}
      </button>
    </form>
    <label class="flex items-center mt-3 text-sm">
      <input v-model="onlyAlexa" type="checkbox" class="w-4 h-4 mr-2 accent-purple-600" />
      Only show links Alexa can play
    </label>

    <p v-if="message" role="status" class="mt-6">{{ message }}</p>
    <ul class="mt-6 space-y-3">
      <li v-for="station in shown" :key="station.url" class="flex items-center p-3 space-x-3 rounded bg-stone-800/80">
        <PlayButton :url="station.url" :name="station.name" />
        <div class="flex-1 min-w-0">
          <div class="text-lg font-semibold break-words">{{ station.name }}</div>
          <div class="text-sm break-words text-stone-400">{{ station.info }}</div>
          <div v-if="linkProblem(station.url)" class="text-sm text-amber-300">{{ linkProblem(station.url) }}</div>
        </div>
        <span v-if="have.has(station.url)" class="text-sm font-semibold text-green-400 shrink-0">Added</span>
        <button v-else type="button" :disabled="adding" :aria-label="`Add ${station.name}`" @click="add(station)"
          class="px-3 py-1 font-semibold border rounded shrink-0 border-purple-500 text-purple-300 hover:bg-purple-900 disabled:opacity-50">Add</button>
      </li>
    </ul>
    <p v-if="shown.length" class="mt-6 text-sm text-stone-400">Station list from Radio Browser, which anyone can edit, so listen before you add.</p>
  </div>
</template>

<script setup>
import { useToast } from "vue-toastification/dist/index.mjs";

const toast = useToast();
const SERVERS = ["https://de1.api.radio-browser.info", "https://de2.api.radio-browser.info", "https://fi1.api.radio-browser.info", "https://all.api.radio-browser.info"];

const words = ref("");
const onlyAlexa = ref(true);
const busy = ref(false);
const adding = ref(false);
const message = ref("");
const results = ref([]);
const have = ref(new Set());

const shown = computed(() => results.value.filter((s) => !onlyAlexa.value || !linkProblem(s.url)).slice(0, 60));

const loadHave = async () => {
  const channels = await getDocsFromFirestore("channels");
  if (!Array.isArray(channels)) return;
  have.value = new Set(channels.flatMap((c) => c.stations.map((s) => webLink(s.url))));
  return sortChannels(channels);
};
onMounted(loadHave);

const ask = async (params) => {
  const query = new URLSearchParams({ hidebroken: "true", limit: "60", order: "votes", reverse: "true", ...params });
  let failure;
  for (const server of SERVERS) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 8000);
    try {
      const res = await fetch(`${server}/json/stations/search?${query}`, { signal: stop.signal });
      if (res.ok) return await res.json();
      failure = new Error(res.status);
    } catch (error) {
      failure = error;
    } finally {
      clearTimeout(timer);
    }
  }
  throw failure;
};

const search = async () => {
  const text = words.value.trim();
  if (!text) return;
  busy.value = true;
  message.value = "";
  results.value = [];
  // the same words can be a name, a style or a country
  const answers = await Promise.allSettled([ask({ name: text }), ask({ tag: text.toLowerCase() }), ask({ country: text })]);
  busy.value = false;
  if (answers.every((a) => a.status === "rejected")) {
    message.value = "The station list isn't answering. Try again in a minute.";
    return;
  }
  const found = new Map();
  for (const x of answers.flatMap((a) => (a.status === "fulfilled" && Array.isArray(a.value) ? a.value : []))) {
    const [entry] = readPlaylist(`#EXTINF:-1,${String(x.name || "").replace(/\s+/g, " ")}\n${String(x.url_resolved || x.url || "").trim()}`);
    if (!entry || found.has(entry.url)) continue;
    const info = [x.country, x.codec !== "UNKNOWN" && x.codec, x.bitrate > 0 && `${x.bitrate} kbps`].filter(Boolean).join(" · ");
    found.set(entry.url, { name: entry.name, url: entry.url, info });
  }
  results.value = [...found.values()];
  if (!results.value.length) message.value = `Nothing found for "${text}". Try one word, or part of the name.`;
  else if (!shown.value.length) message.value = `Found ${results.value.length}, but Alexa can't play any of them. Untick the box to see them.`;
};

const add = async (station) => {
  adding.value = true;
  try {
    const channels = await loadHave();
    if (!channels) throw new Error("can't read the list");
    await addEntries(channels, [{ channel: station.name, name: station.name, url: station.url }]);
    have.value = new Set([...have.value, station.url]);
    toast(`${station.name} added`);
  } catch (error) {
    console.log(error);
    toast("Couldn't add it. Try again.");
  }
  adding.value = false;
};
</script>
