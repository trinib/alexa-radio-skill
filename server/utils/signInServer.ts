// The Firestore rules only let you in, so the server signs in as you too.
import { getAuth, signInWithEmailAndPassword } from "firebase/auth";

let pending: Promise<any> | undefined;

export const signInServer = async (app: any) => {
  const email = process.env.FIREBASE_EMAIL?.trim();
  const password = process.env.FIREBASE_PASSWORD;
  if (!email || !password) return;

  const auth = getAuth(app);
  if (auth.currentUser) return;
  pending = pending || signInWithEmailAndPassword(auth, email, password);
  try {
    await pending;
  } catch (error: any) {
    console.log("Server sign-in failed:", error.code || error.message);
  } finally {
    pending = undefined;
  }
};
