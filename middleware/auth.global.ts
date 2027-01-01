// Every page except Help needs you to be signed in.
// This only hides the pages: the Firestore rules are what protect the data.
import { initializeApp } from "firebase/app";
import { getAuth, onAuthStateChanged } from "firebase/auth";

export default defineNuxtRouteMiddleware(async (to) => {
  if (process.server) return;
  const config = useRuntimeConfig();
  const app = initializeApp({
    apiKey: config.public.FIREBASE_API_KEY,
    projectId: config.public.FIREBASE_PROJECT_ID,
  });
  const auth = getAuth(app);
  // Firebase needs a moment to restore a saved sign-in
  const user = await new Promise((resolve) => {
    const stop = onAuthStateChanged(auth, (current) => { setTimeout(() => stop()); resolve(current); });
  });

  if (to.path === "/signin") return user ? navigateTo("/") : undefined;
  if (!user && to.path !== "/help") return navigateTo("/signin");
});
