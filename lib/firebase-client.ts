// Firebase client SDK (runs in the browser). It can sign users in and, thanks to
// the security rules, read their own wallet. It can never change a balance.

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore, type Firestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// Emulator connections can only be made once; remember them across hot reloads.
const globalState = globalThis as unknown as {
  __walletEmulators?: { auth?: boolean; firestore?: boolean };
};

function getClientApp(): FirebaseApp {
  return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
}

export function getClientAuth(): Auth {
  const auth = getAuth(getClientApp());
  const state = (globalState.__walletEmulators ??= {});
  if (process.env.NEXT_PUBLIC_USE_EMULATORS === "true" && !state.auth) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    state.auth = true;
  }
  return auth;
}

export function getClientDb(): Firestore {
  const db = getFirestore(getClientApp());
  const state = (globalState.__walletEmulators ??= {});
  if (process.env.NEXT_PUBLIC_USE_EMULATORS === "true" && !state.firestore) {
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
    state.firestore = true;
  }
  return db;
}
