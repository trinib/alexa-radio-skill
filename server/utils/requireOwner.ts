import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { signInServer } from "~~/server/utils/signInServer";

// True only if the request comes from the same Firebase user the server signs in as
export const isOwner = async (authorization?: string) => {
  const idToken = authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!idToken) return false;

  const config = useRuntimeConfig();
  const app = initializeApp({
    apiKey: config.private.FIREBASE_API_KEY,
    projectId: config.private.FIREBASE_PROJECT_ID,
  });
  await signInServer(app);
  const owner = getAuth(app).currentUser?.uid;
  if (!owner) return false;

  // Google checks the token and says whose it is
  const res = await globalThis.fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${config.private.FIREBASE_API_KEY}`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken }) },
  );
  if (!res.ok) return false;
  const { users } = await res.json();
  return users?.[0]?.localId === owner;
};
