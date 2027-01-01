<template>
  <form class="max-w-sm px-4 py-12 mx-auto space-y-4" @submit.prevent="login">
    <h1 class="text-2xl font-bold text-violet-400">Sign in</h1>
    <label class="block">
      <span class="text-sm font-semibold">Email</span>
      <input v-model="email" type="email" autocomplete="username" required
        class="w-full px-3 py-2 mt-1 border rounded bg-stone-900 border-stone-600 focus:outline-none focus:border-violet-400" />
    </label>
    <label class="block">
      <span class="text-sm font-semibold">Password</span>
      <input v-model="password" type="password" autocomplete="current-password" required
        class="w-full px-3 py-2 mt-1 border rounded bg-stone-900 border-stone-600 focus:outline-none focus:border-violet-400" />
    </label>
    <p v-if="message" role="alert" class="text-sm text-red-400">{{ message }}</p>
    <button type="submit" :disabled="busy"
      class="w-full px-4 py-2 font-bold text-white rounded bg-purple-800 hover:bg-purple-700 disabled:opacity-50">
      {{ busy ? "Signing in..." : "Sign in" }}
    </button>
  </form>
</template>

<script setup>
import { getAuth, signInWithEmailAndPassword } from "firebase/auth";

const email = ref("");
const password = ref("");
const message = ref("");
const busy = ref(false);

const reasons = {
  "auth/too-many-requests": "Too many tries. Wait a few minutes.",
  "auth/network-request-failed": "No connection. Try again.",
  "auth/operation-not-allowed": "Turn on Email/Password in Firebase Authentication.",
  "auth/configuration-not-found": "Turn on Email/Password in Firebase Authentication.",
  "auth/user-disabled": "This user is disabled in Firebase.",
};

const login = async () => {
  busy.value = true;
  message.value = "";
  try {
    await signInWithEmailAndPassword(getAuth(), email.value.trim(), password.value);
    await navigateTo("/");
  } catch (error) {
    message.value = reasons[error.code] || "Wrong email or password.";
  } finally {
    busy.value = false;
  }
};
</script>
