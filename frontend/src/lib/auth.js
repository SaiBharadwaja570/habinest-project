import { initializeApp } from "firebase/app";
import { getAuth, onAuthStateChanged, signOut } from "firebase/auth";
import axios from "axios";
import { useSyncExternalStore } from "react";

const env = import.meta.env;
export const auth = getAuth(initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID, appId: env.VITE_FIREBASE_APP_ID,
}));
const subscribe = listener => onAuthStateChanged(auth, listener);
export const useIdentity = () => useSyncExternalStore(subscribe, () => auth.currentUser);
export const logout = () => signOut(auth);

async function bearer() {
  await auth.authStateReady();
  return auth.currentUser ? "Bearer " + await auth.currentUser.getIdToken() : null;
}

axios.interceptors.request.use(async config => {
  const url = new URL(axios.getUri(config), location.origin);
  if (url.origin === location.origin && url.pathname.startsWith("/api/")) {
    const token = await bearer();
    if (token) config.headers.Authorization = token;
  }
  return config;
});

export async function apiFetch(path, options = {}) {
  if (!path.startsWith("/api/")) throw new Error("Expected a Habinest API path");
  const headers = new Headers(options.headers);
  const token = await bearer();
  if (token) headers.set("Authorization", token);
  return fetch(path, { ...options, headers });
}

export async function assistantFetch(path, options = {}) {
  if (!path.startsWith("/v1/")) throw new Error("Expected a Habinest assistant path");
  const headers = new Headers(options.headers);
  const token = await bearer();
  if (token) headers.set("Authorization", token);
  return fetch(path, { ...options, headers });
}
