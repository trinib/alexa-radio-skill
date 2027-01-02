<template>
  <div class="max-w-xl px-3 py-8 mx-auto">
    <h1 class="text-2xl font-bold text-purple-100 font-arvo">Import and export</h1>

    <section class="p-4 mt-6 border rounded bg-stone-900 border-stone-700">
      <h2 class="text-xl font-bold">Export</h2>
      <p class="mt-1 text-sm text-stone-400">The backup keeps everything, including nicknames. The .m3u file works in other radio apps.</p>
      <div class="flex flex-wrap gap-3 mt-4">
        <button type="button" :disabled="!channels.length" class="btn" @click="save('my-radio-backup.json', writeBackup(channels), 'application/json')">Download backup</button>
        <button type="button" :disabled="!channels.length" class="btn" @click="save('my-radio.m3u', writeM3u(channels), 'audio/x-mpegurl')">Download .m3u</button>
      </div>
    </section>

    <section class="p-4 mt-6 border rounded bg-stone-900 border-stone-700">
      <h2 class="text-xl font-bold">Import</h2>
      <label class="block mt-1 text-sm text-stone-400" for="file">Choose a backup or an .m3u file. Nothing you already have is changed or removed.</label>
      <input id="file" type="file" accept=".m3u,.m3u8,.json,audio/x-mpegurl,application/json" class="block w-full mt-3 text-sm" @change="open" />
      <p v-if="message" role="status" class="mt-4">{{ message }}</p>

      <template v-if="rows.length">
        <div class="flex items-center justify-between mt-6">
          <span class="font-semibold">{{ picked.length }} of {{ rows.length }} picked</span>
          <button type="button" class="text-sm underline" @click="pickAll">{{ allPicked ? "Pick none" : "Pick all" }}</button>
        </div>
        <ul class="mt-3 space-y-2">
          <li v-for="row in rows" :key="row.id" class="flex items-center p-3 space-x-3 rounded bg-stone-800/80">
            <input :id="`row-${row.id}`" v-model="row.pick" type="checkbox" :disabled="row.have" class="w-5 h-5 shrink-0 accent-purple-600" />
            <label :for="`row-${row.id}`" class="flex-1 min-w-0">
              <span class="block font-semibold break-words">{{ row.name }}</span>
              <span v-if="row.channel !== row.name" class="block text-sm text-stone-400">in {{ row.channel }}</span>
              <span v-if="row.have" class="block text-sm text-green-400">You already have this link</span>
              <span v-else-if="row.problem" class="block text-sm text-amber-300">{{ row.problem }}</span>
            </label>
            <PlayButton :url="row.url" :name="row.name" />
          </li>
        </ul>
        <button type="button" :disabled="!picked.length || saving" class="w-full mt-4 btn" @click="addPicked">
          {{ saving ? "Adding..." : `Add ${picked.length} ${picked.length === 1 ? "station" : "stations"}` }}
        </button>
      </template>
    </section>
  </div>
</template>

<script setup>
import { useToast } from "vue-toastification/dist/index.mjs";

const toast = useToast();
const MAX = 400;
const channels = ref([]);
const rows = ref([]);
const message = ref("");
const saving = ref(false);

const load = async () => {
  const saved = await getDocsFromFirestore("channels");
  if (Array.isArray(saved)) channels.value = sortChannels(saved);
  else message.value = "Can't read your stations. Check the Firestore rules.";
  return Array.isArray(saved);
};
onMounted(load);

const open = async (event) => {
  const file = event.target.files[0];
  rows.value = [];
  message.value = "";
  if (!file || !(await load())) return;
  if (file.size > 5e6) { message.value = "That file is too big for a station list."; return; }

  let entries = [];
  try {
    entries = readPlaylist(await file.text());
  } catch (error) {
    console.log(error);
  }
  if (!entries.length) { message.value = "No stations found in that file."; return; }
  if (entries.length > MAX) message.value = `That file has ${entries.length} stations. Showing the first ${MAX}.`;

  const have = new Set(channels.value.flatMap((c) => c.stations.map((s) => webLink(s.url))));
  rows.value = entries.slice(0, MAX).map((entry, id) => {
    const problem = linkProblem(entry.url);
    return { ...entry, id, problem, have: have.has(entry.url), pick: !problem && !have.has(entry.url) };
  });
};

const picked = computed(() => rows.value.filter((row) => row.pick && !row.have));
const allPicked = computed(() => rows.value.every((row) => row.pick || row.have));
const pickAll = () => {
  const to = !allPicked.value;
  rows.value.forEach((row) => { if (!row.have) row.pick = to; });
};

const addPicked = async () => {
  saving.value = true;
  try {
    const count = picked.value.length;
    if (!(await load())) throw new Error("can't read the list");
    await addEntries(channels.value, picked.value);
    toast(`${count} ${count === 1 ? "station" : "stations"} added`);
    await navigateTo("/");
  } catch (error) {
    console.log(error);
    message.value = "Couldn't add them. Nothing was saved. Try again.";
  }
  saving.value = false;
};

const save = (name, text, type) => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
</script>

<style scoped>
.btn { @apply px-4 py-2 font-semibold rounded bg-purple-900 text-stone-200 hover:bg-purple-700 disabled:opacity-50; }
</style>
